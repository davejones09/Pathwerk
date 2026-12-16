import { stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { BrowserWindow, app, dialog, ipcMain, protocol, type WebContents } from 'electron'
import { createId, detectSourceKind } from '@pathwerk/core'
import type { ImportJob, ImportRequestItem, MediaEvent, PickedFile } from '../preload/api'
import { findFfmpeg } from './converter'
import { locateAsset } from './media-files'
import { importFile } from './media-import'
import { fileResponse } from './media-response'

/** Projektordner, die in diesem Fenster geöffnet wurden – nur aus diesen darf die Vorschau lesen. */
export const openedProjectDirs = new Set<string>()

export const MEDIA_SCHEME = 'pwmedia'

/** Muss vor `app.whenReady()` aufgerufen werden. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
    },
  ])
}

/** Wo liegt das mitgelieferte FFmpeg? (Entwicklung: apps/editor/resources/ffmpeg, fertiges Programm: resources/ffmpeg) */
function ffmpegFolders(): string[] {
  return app.isPackaged
    ? [join(process.resourcesPath, 'ffmpeg')]
    : [join(app.getAppPath(), 'resources', 'ffmpeg')]
}

async function describe(paths: string[]): Promise<PickedFile[]> {
  const result: PickedFile[] = []
  for (const path of paths) {
    try {
      const info = await stat(path)
      if (!info.isFile()) continue
      result.push({ path, name: basename(path), bytes: info.size, source: detectSourceKind(path) })
    } catch {
      // Datei nicht lesbar – einfach weglassen
    }
  }
  return result
}

// Eine Warteschlange pro Programm: Umwandlungen laufen nacheinander im Hintergrund
let queue: Promise<void> = Promise.resolve()

function send(target: WebContents, event: MediaEvent): void {
  if (!target.isDestroyed()) target.send('media:event', event)
}

export function registerMediaIpc(): void {
  protocol.handle(MEDIA_SCHEME, async (request) => {
    const url = new URL(request.url)
    const id = url.pathname.replace(/^\//, '')
    const dir = url.searchParams.get('dir') ?? ''
    if (!openedProjectDirs.has(dir)) return new Response('Kein Zugriff', { status: 403 })
    const file = await locateAsset(dir, id)
    if (!file) return new Response('Nicht gefunden', { status: 404 })
    // Mit Bereichsanfragen, damit man in Videos springen kann
    return fileResponse(file, request.headers.get('range'))
  })

  ipcMain.handle('media:pick-files', async (event) => {
    // Für automatische Oberflächen-Tests: Datei-Dialog wird übersprungen (bei jedem Aufruf neu gelesen)
    const e2eFiles = process.env['PATHWERK_E2E_FILES']
    if (e2eFiles) return describe(e2eFiles.split('|'))
    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: 'Medien',
          extensions: [
            'jpg',
            'jpeg',
            'png',
            'webp',
            'gif',
            'bmp',
            'tif',
            'tiff',
            'avif',
            'mp3',
            'wav',
            'ogg',
            'flac',
            'm4a',
            'aac',
            'opus',
            'mp4',
            'm4v',
            'mov',
            'avi',
            'mkv',
            'webm',
            'wmv',
          ],
        },
      ],
    }
    const picked = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)
    return picked.canceled ? [] : describe(picked.filePaths)
  })

  ipcMain.handle('media:inspect', (_e, paths: string[]) => describe(paths))

  ipcMain.handle('media:ffmpeg-status', async () => {
    const tools = await findFfmpeg(ffmpegFolders())
    return {
      available: tools !== null && tools.h264.length > 0,
      videoEncoder: tools?.h264[0] ?? null,
    }
  })

  ipcMain.handle(
    'media:start',
    (
      event,
      dir: string,
      items: ImportRequestItem[],
      options: { keepOriginals: boolean; knownHashes: string[] },
    ): ImportJob[] => {
      if (!openedProjectDirs.has(dir)) return []
      const jobs = items.map((item) => ({
        ...item,
        newName: item.name,
        jobId: createId('asset'),
        name: item.name ? `${item.name}.mp4` : basename(item.path),
      }))
      const known = new Set(options.knownHashes)
      const sender = event.sender

      queue = queue.then(async () => {
        const ffmpeg = await findFfmpeg(ffmpegFolders())
        for (const job of jobs) {
          let last = -1
          // Etappe 5d: Schnitt eines vorhandenen Videos – Quelle ist dessen aktuelle Datei
          if (job.fromAssetId) {
            const source = await locateAsset(dir, job.fromAssetId)
            if (!source) {
              send(sender, { type: 'failed', jobId: job.jobId, error: 'read-failed' })
              continue
            }
            job.path = source
          }
          const outcome = await importFile(
            dir,
            { ...job, name: job.newName },
            { keepOriginals: options.keepOriginals, knownHashes: known, ffmpeg },
            (percent) => {
              // Höchstens bei jedem ganzen Prozent eine Meldung schicken
              const rounded = Math.floor(percent)
              if (rounded !== last) {
                last = rounded
                send(sender, { type: 'progress', jobId: job.jobId, percent: rounded })
              }
            },
          ).catch(() => ({ type: 'failed' as const, error: 'convert-failed' as const }))

          if (outcome.type === 'done') {
            known.add(outcome.asset.hash)
            send(sender, {
              type: 'done',
              jobId: job.jobId,
              asset: outcome.asset,
              converted: outcome.converted,
            })
          } else if (outcome.type === 'duplicate') {
            send(sender, { type: 'duplicate', jobId: job.jobId, hash: outcome.hash })
          } else {
            if ('detail' in outcome && outcome.detail) console.error(outcome.detail)
            send(sender, { type: 'failed', jobId: job.jobId, error: outcome.error })
          }
        }
      })
      return jobs.map(({ jobId, path, name, kind }) => ({ jobId, path, name, kind }))
    },
  )
}
