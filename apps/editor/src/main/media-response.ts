import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname } from 'node:path'
import { Readable } from 'node:stream'

/**
 * Liefert eine Mediendatei an die Oberfläche aus – mit „Bereichsanfragen“ (Range):
 * Der Video-Player fragt beim Springen in der Zeitleiste nur das passende Stück der Datei an.
 * Ohne das lässt sich in Videos nicht spulen.
 */

const MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
}

export interface ByteRange {
  start: number
  end: number
}

/**
 * Wertet den Range-Kopf aus, z. B. „bytes=100-199“, „bytes=500-“ oder „bytes=-300“ (die letzten 300).
 * `null` = kein gültiger Bereich → ganze Datei. `'unsatisfiable'` = Bereich liegt außerhalb der Datei.
 */
export function parseRange(
  header: string | null,
  size: number,
): ByteRange | null | 'unsatisfiable' {
  if (!header) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, from, to] = match
  if (from === '' && to === '') return null
  let start: number
  let end: number
  if (from === '') {
    // Suffix: die letzten n Bytes
    start = Math.max(0, size - Number(to))
    end = size - 1
  } else {
    start = Number(from)
    end = to === '' ? size - 1 : Math.min(Number(to), size - 1)
  }
  if (start >= size || start > end) return 'unsatisfiable'
  return { start, end }
}

export async function fileResponse(file: string, rangeHeader: string | null): Promise<Response> {
  const { size } = await stat(file)
  const type = MIME[extname(file).toLowerCase()] ?? 'application/octet-stream'
  const range = parseRange(rangeHeader, size)
  const common = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' }

  if (range === 'unsatisfiable') {
    return new Response(null, {
      status: 416,
      headers: { ...common, 'Content-Range': `bytes */${size}` },
    })
  }
  if (range === null) {
    const body = Readable.toWeb(createReadStream(file)) as ReadableStream
    return new Response(body, {
      status: 200,
      headers: { ...common, 'Content-Length': String(size) },
    })
  }
  const body = Readable.toWeb(
    createReadStream(file, { start: range.start, end: range.end }),
  ) as ReadableStream
  return new Response(body, {
    status: 206,
    headers: {
      ...common,
      'Content-Length': String(range.end - range.start + 1),
      'Content-Range': `bytes ${range.start}-${range.end}/${size}`,
    },
  })
}
