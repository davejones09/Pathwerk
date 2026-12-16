import { execFile, spawn } from 'node:child_process'
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import {
  JPEG_QUALITY,
  cutDuration,
  planAudio,
  planImage,
  planVideo,
  videoFilterGraph,
  type ImagePlan,
  type VideoCut,
} from '@pathwerk/core'
import sharp from 'sharp'
import { pathExists } from './project-store'

const run = promisify(execFile)

export type ConvertError = 'unsupported' | 'ffmpeg-missing' | 'convert-failed'

export class ConvertFailure extends Error {
  constructor(
    public readonly code: ConvertError,
    detail?: string,
  ) {
    super(detail ?? code)
  }
}

export interface ConvertResult {
  ext: string
  width?: number
  height?: number
  durationMs?: number
  hasAlpha?: boolean
  converted: boolean
}

type Progress = (percent: number) => void

// ---------------------------------------------------------------------------
// Bilder
// ---------------------------------------------------------------------------

export async function inspectImage(src: string) {
  try {
    const image = sharp(src, { animated: true })
    const meta = await image.metadata()
    const animated = (meta.pages ?? 1) > 1
    // Hat das Bild wirklich durchsichtige Stellen? (Viele PNGs haben einen Alphakanal, der überall voll deckend ist.)
    const hasTransparency =
      meta.hasAlpha === true && !animated
        ? !(await sharp(src).stats()).isOpaque
        : meta.hasAlpha === true
    const w = meta.width ?? 0
    const h = meta.pageHeight ?? meta.height ?? 0
    // Hochkant fotografierte Bilder: Breite und Höhe gelten nach dem Drehen
    const swapped = (meta.orientation ?? 1) >= 5
    return {
      format: meta.format ?? '',
      width: swapped ? h : w,
      height: swapped ? w : h,
      hasTransparency,
      animated,
      rotated: (meta.orientation ?? 1) !== 1,
    }
  } catch {
    throw new ConvertFailure('unsupported')
  }
}

export async function convertImage(
  src: string,
  destWithoutExt: string,
): Promise<ConvertResult & { dest: string }> {
  const info = await inspectImage(src)
  const plan: ImagePlan = planImage(info)
  // Gedrehte Fotos werden immer neu gespeichert, damit sie überall richtig herum erscheinen
  const action = info.rotated && plan.ext === 'jpg' ? 'convert' : plan.action
  const dest = `${destWithoutExt}.${plan.ext}`
  await mkdir(dirname(dest), { recursive: true })
  const size = plan.resize ?? { width: info.width, height: info.height }

  if (action === 'copy') {
    await copyFile(src, dest)
  } else {
    try {
      let pipeline = sharp(src).rotate()
      if (plan.resize)
        pipeline = pipeline.resize(plan.resize.width, plan.resize.height, { fit: 'inside' })
      if (plan.ext === 'jpg') {
        pipeline = pipeline
          .flatten({ background: '#ffffff' })
          .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      } else if (plan.ext === 'webp') {
        pipeline = pipeline.webp({ quality: 90 })
      } else {
        pipeline = pipeline.png({ compressionLevel: 9 })
      }
      await pipeline.toFile(dest)
    } catch (error) {
      throw new ConvertFailure('convert-failed', String(error))
    }
  }
  return {
    dest,
    ext: plan.ext,
    width: size.width,
    height: size.height,
    hasAlpha: info.hasTransparency,
    converted: action === 'convert',
  }
}

// ---------------------------------------------------------------------------
// FFmpeg (Ton und Video)
// ---------------------------------------------------------------------------

export interface FfmpegTools {
  ffmpeg: string
  ffprobe: string
  /** H.264-Umwandler in bevorzugter Reihenfolge (nur LGPL-taugliche zuerst) */
  h264: string[]
  mp3: string | null
}

// libopenh264 (Cisco, BSD) und die Umwandler von Windows/macOS sind mit dem LGPL-Build erlaubt.
// libx264 (GPL) wird nur genutzt, wenn eine selbst installierte FFmpeg-Version ihn mitbringt.
const H264_PREFERENCE = ['libopenh264', 'h264_mf', 'h264_videotoolbox', 'libx264']

const exe = (name: string): string => (process.platform === 'win32' ? `${name}.exe` : name)

async function probeTools(ffmpeg: string, ffprobe: string): Promise<FfmpegTools | null> {
  try {
    const { stdout } = await run(ffmpeg, ['-hide_banner', '-encoders'], {
      maxBuffer: 4 * 1024 * 1024,
    })
    await run(ffprobe, ['-version'])
    const has = (name: string): boolean =>
      new RegExp(`^\\s*[A-Z.]{6}\\s+${name}\\s`, 'm').test(stdout)
    return {
      ffmpeg,
      ffprobe,
      h264: H264_PREFERENCE.filter(has),
      mp3: has('libmp3lame') ? 'libmp3lame' : has('libshine') ? 'libshine' : null,
    }
  } catch {
    return null
  }
}

let cached: Promise<FfmpegTools | null> | null = null

/**
 * Sucht FFmpeg: 1. Umgebungsvariable PATHWERK_FFMPEG_DIR, 2. mitgelieferter Ordner `resources/ffmpeg`,
 * 3. eine auf dem Computer installierte Version.
 */
export function findFfmpeg(folders: string[]): Promise<FfmpegTools | null> {
  cached ??= (async () => {
    const candidates = [process.env['PATHWERK_FFMPEG_DIR'], ...folders].filter(
      (f): f is string => typeof f === 'string' && f !== '',
    )
    for (const folder of candidates) {
      const ffmpeg = join(folder, exe('ffmpeg'))
      if (await pathExists(ffmpeg)) {
        const tools = await probeTools(ffmpeg, join(folder, exe('ffprobe')))
        if (tools) return tools
      }
    }
    return probeTools('ffmpeg', 'ffprobe')
  })()
  return cached
}

interface ProbeResult {
  container: string
  durationMs: number
  video: { codec: string; width: number; height: number } | null
  audio: { codec: string } | null
}

export async function probe(tools: FfmpegTools, src: string): Promise<ProbeResult> {
  try {
    const { stdout } = await run(
      tools.ffprobe,
      ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', src],
      { maxBuffer: 8 * 1024 * 1024 },
    )
    const data = JSON.parse(stdout) as {
      format?: { format_name?: string; duration?: string }
      streams?: {
        codec_type?: string
        codec_name?: string
        width?: number
        height?: number
        disposition?: { attached_pic?: number }
      }[]
    }
    const streams = data.streams ?? []
    // Cover-Bilder in MP3-Dateien sind kein Video
    const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
    const a = streams.find((s) => s.codec_type === 'audio')
    return {
      container: data.format?.format_name ?? '',
      durationMs: Math.round(Number(data.format?.duration ?? 0) * 1000),
      video: v ? { codec: v.codec_name ?? '', width: v.width ?? 0, height: v.height ?? 0 } : null,
      audio: a ? { codec: a.codec_name ?? '' } : null,
    }
  } catch {
    throw new ConvertFailure('unsupported')
  }
}

function runFfmpeg(
  tools: FfmpegTools,
  args: string[],
  durationMs: number,
  onProgress: Progress,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      tools.ffmpeg,
      ['-hide_banner', '-nostats', '-progress', 'pipe:1', '-y', ...args],
      { windowsHide: true },
    )
    let errors = ''
    child.stdout.on('data', (chunk: Buffer) => {
      const match = /out_time_us=(\d+)/.exec(chunk.toString())
      if (match && durationMs > 0)
        onProgress(Math.min(99, (Number(match[1]) / 1000 / durationMs) * 100))
    })
    child.stderr.on('data', (chunk: Buffer) => {
      errors = (errors + chunk.toString()).slice(-4000)
    })
    child.on('error', (error) => reject(new ConvertFailure('convert-failed', String(error))))
    child.on('close', (code) =>
      code === 0 ? resolve() : reject(new ConvertFailure('convert-failed', errors)),
    )
  })
}

function h264Args(encoder: string): string[] {
  switch (encoder) {
    case 'libx264':
      return ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p']
    case 'h264_mf':
      return ['-c:v', 'h264_mf', '-b:v', '6M', '-pix_fmt', 'nv12']
    default:
      return ['-c:v', encoder, '-b:v', '6M', '-pix_fmt', 'yuv420p']
  }
}

export async function convertAudio(
  tools: FfmpegTools | null,
  src: string,
  destWithoutExt: string,
  onProgress: Progress,
): Promise<ConvertResult & { dest: string }> {
  if (!tools) throw new ConvertFailure('ffmpeg-missing')
  const info = await probe(tools, src)
  if (!info.audio) throw new ConvertFailure('unsupported')
  const dest = `${destWithoutExt}.mp3`
  await mkdir(dirname(dest), { recursive: true })
  const action = planAudio(info.audio.codec)
  if (action === 'copy') {
    await copyFile(src, dest)
  } else {
    if (!tools.mp3) throw new ConvertFailure('ffmpeg-missing')
    await runFfmpeg(
      tools,
      ['-i', src, '-vn', '-map_metadata', '-1', '-c:a', tools.mp3, '-b:a', '192k', dest],
      info.durationMs,
      onProgress,
    )
  }
  return { dest, ext: 'mp3', durationMs: info.durationMs, converted: action === 'convert' }
}

export async function convertVideo(
  tools: FfmpegTools | null,
  src: string,
  destWithoutExt: string,
  onProgress: Progress,
  /** Etappe 5d: stabilisieren (deshake) und/oder schneiden – erzwingt eine Neu-Umwandlung */
  edit: { stabilize?: boolean; cut?: VideoCut | null } = {},
): Promise<ConvertResult & { dest: string }> {
  if (!tools) throw new ConvertFailure('ffmpeg-missing')
  const info = await probe(tools, src)
  if (!info.video) throw new ConvertFailure('unsupported')
  const plan = planVideo({
    container: info.container,
    videoCodec: info.video.codec,
    audioCodec: info.audio?.codec ?? null,
    width: info.video.width,
    height: info.video.height,
  })
  const dest = `${destWithoutExt}.mp4`
  await mkdir(dirname(dest), { recursive: true })
  const size = plan.resize ?? { width: info.video.width, height: info.video.height }

  const editing = !!edit.stabilize || !!edit.cut
  if (plan.action === 'copy' && !editing) {
    await copyFile(src, dest)
  } else {
    if (tools.h264.length === 0) throw new ConvertFailure('ffmpeg-missing')
    // Gerade Seitenlängen sind Pflicht für H.264
    const scale = plan.resize
      ? `scale=${plan.resize.width}:${plan.resize.height}`
      : 'scale=trunc(iw/2)*2:trunc(ih/2)*2'
    const { graph, audio: keepAudio } = videoFilterGraph({
      cut: edit.cut ?? null,
      hasAudio: !!info.audio,
      stabilize: !!edit.stabilize,
      scale,
    })
    const audio = keepAudio ? ['-map', '[aout]', '-c:a', 'aac', '-b:a', '192k'] : ['-an']
    const duration = edit.cut ? cutDuration(edit.cut) : info.durationMs
    let lastError: unknown = null
    // Klappt ein Umwandler nicht (z. B. fehlende Grafiktreiber), wird der nächste probiert
    for (const encoder of tools.h264) {
      try {
        await runFfmpeg(
          tools,
          [
            '-i',
            src,
            '-filter_complex',
            graph,
            '-map',
            '[vout]',
            ...h264Args(encoder),
            ...audio,
            '-movflags',
            '+faststart',
            '-map_metadata',
            '-1',
            dest,
          ],
          duration,
          onProgress,
        )
        lastError = null
        break
      } catch (error) {
        lastError = error
      }
    }
    if (lastError) throw lastError
  }
  return {
    dest,
    ext: 'mp4',
    width: size.width,
    height: size.height,
    durationMs: edit.cut ? cutDuration(edit.cut) : info.durationMs,
    converted: plan.action === 'convert' || editing,
  }
}
