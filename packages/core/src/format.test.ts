import { describe, expect, it } from 'vitest'
import { FORMAT_VERSION, checkFormat } from './format'

describe('Speicherformat', () => {
  it('erkennt aktuelle Dateien', () => {
    expect(checkFormat({ formatVersion: FORMAT_VERSION })).toEqual({ status: 'current' })
  })

  it('erkennt zu neue Dateien', () => {
    expect(checkFormat({ formatVersion: FORMAT_VERSION + 1 })).toEqual({
      status: 'too-new',
      version: FORMAT_VERSION + 1,
    })
  })

  it('lehnt kaputte Dateien ab', () => {
    expect(checkFormat(null)).toEqual({ status: 'invalid' })
    expect(checkFormat({})).toEqual({ status: 'invalid' })
    expect(checkFormat({ formatVersion: '1' })).toEqual({ status: 'invalid' })
    expect(checkFormat({ formatVersion: 0 })).toEqual({ status: 'invalid' })
  })
})
