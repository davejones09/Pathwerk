import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { fileResponse, parseRange } from './media-response'

describe('parseRange', () => {
  it('versteht die üblichen Formen', () => {
    expect(parseRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
    expect(parseRange('bytes=-300', 1000)).toEqual({ start: 700, end: 999 })
    expect(parseRange('bytes=900-5000', 1000)).toEqual({ start: 900, end: 999 })
  })
  it('ignoriert Unsinn und erkennt Bereiche außerhalb der Datei', () => {
    expect(parseRange(null, 1000)).toBeNull()
    expect(parseRange('kaputt', 1000)).toBeNull()
    expect(parseRange('bytes=2000-', 1000)).toBe('unsatisfiable')
  })
})

describe('fileResponse', () => {
  let dir = ''
  afterAll(async () => {
    if (dir) await rm(dir, { recursive: true, force: true })
  })

  it('liefert Teilstücke (für das Springen im Video) und ganze Dateien', async () => {
    dir = await mkdtemp(join(tmpdir(), 'pathwerk-range-'))
    const file = join(dir, 'film.mp4')
    await writeFile(file, Buffer.from('0123456789'))

    const part = await fileResponse(file, 'bytes=2-5')
    expect(part.status).toBe(206)
    expect(part.headers.get('Content-Range')).toBe('bytes 2-5/10')
    expect(part.headers.get('Content-Type')).toBe('video/mp4')
    expect(await part.text()).toBe('2345')

    const whole = await fileResponse(file, null)
    expect(whole.status).toBe(200)
    expect(whole.headers.get('Accept-Ranges')).toBe('bytes')
    expect(await whole.text()).toBe('0123456789')

    expect((await fileResponse(file, 'bytes=50-')).status).toBe(416)
  })
})
