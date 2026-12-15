// Lädt FFmpeg (LGPL-Build, ohne GPL-Teile) für die Umwandlung von Ton und Video herunter.
// Läuft automatisch bei `npm install`. Fehler hier brechen die Installation NICHT ab –
// Pathwerk funktioniert dann trotzdem, nur Ton/Video-Umwandlung fehlt.
//
// Quelle: https://github.com/FFmpeg-Builds/FFmpeg-Builds (früher BtbN) (Variante „lgpl“)
import { execFileSync } from 'node:child_process'
import { createWriteStream, existsSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const target = join(root, 'apps', 'editor', 'resources', 'ffmpeg')
const isWindows = process.platform === 'win32'
const exe = (name) => (isWindows ? `${name}.exe` : name)

const BUILDS = {
  'win32-x64': 'ffmpeg-master-latest-win64-lgpl.zip',
  'win32-arm64': 'ffmpeg-master-latest-winarm64-lgpl.zip',
  'linux-x64': 'ffmpeg-master-latest-linux64-lgpl.tar.xz',
  'linux-arm64': 'ffmpeg-master-latest-linuxarm64-lgpl.tar.xz',
}
const BASE_URL = 'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/latest/'

function say(text) {
  console.log(`[Pathwerk] ${text}`)
}

async function main() {
  if (process.env.CI || process.env.PATHWERK_SKIP_FFMPEG) {
    say('FFmpeg-Download übersprungen.')
    return
  }
  if (existsSync(join(target, exe('ffmpeg'))) && existsSync(join(target, exe('ffprobe')))) {
    say('FFmpeg ist schon da.')
    return
  }
  const build = BUILDS[`${process.platform}-${process.arch}`]
  if (!build) {
    say('Für dieses System gibt es noch kein mitgeliefertes FFmpeg.')
    if (process.platform === 'darwin')
      say('Mac: bis Etappe 7 bitte „brew install ffmpeg“ verwenden.')
    return
  }

  const work = await mkdtemp(join(tmpdir(), 'pathwerk-ffmpeg-'))
  try {
    const archive = join(work, build)
    say(`Lade FFmpeg herunter (ca. 100 MB): ${build} …`)
    const response = await fetch(BASE_URL + build)
    if (!response.ok || !response.body)
      throw new Error(`Download fehlgeschlagen (${response.status})`)
    await pipeline(Readable.fromWeb(response.body), createWriteStream(archive))

    say('Entpacke …')
    // Windows 10/11 bringt tar.exe mit, das auch ZIP-Dateien entpacken kann
    const tar = isWindows
      ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
      : 'tar'
    execFileSync(tar, ['-xf', archive, '-C', work], { stdio: 'ignore' })

    const folder = (await readdir(work, { withFileTypes: true })).find((e) => e.isDirectory())
    if (!folder) throw new Error('Unerwarteter Inhalt im Archiv')
    await mkdir(target, { recursive: true })
    for (const name of [exe('ffmpeg'), exe('ffprobe')]) {
      await copyFile(join(work, folder.name, 'bin', name), join(target, name))
    }
    if (existsSync(join(work, folder.name, 'LICENSE.txt'))) {
      await copyFile(join(work, folder.name, 'LICENSE.txt'), join(target, 'LICENSE.txt'))
    }
    await writeFile(
      join(target, 'QUELLE.txt'),
      `FFmpeg (LGPL-Build) von ${BASE_URL}${build}\nHeruntergeladen am ${new Date().toISOString()}\n`,
    )
    say('FFmpeg ist bereit.')
  } catch (error) {
    say(`FFmpeg konnte nicht geladen werden: ${error.message}`)
    say('Pathwerk startet trotzdem. Später erneut versuchen mit: npm run ffmpeg')
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

await main()
