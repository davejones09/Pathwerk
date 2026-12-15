import { FORMAT_VERSION } from '@pathwerk/core'
import { describe, expect, it } from 'vitest'
import { getPlayerInfo } from './index'

describe('Player', () => {
  it('versteht das aktuelle Speicherformat', () => {
    expect(getPlayerInfo().supportedFormatVersion).toBe(FORMAT_VERSION)
  })
})
