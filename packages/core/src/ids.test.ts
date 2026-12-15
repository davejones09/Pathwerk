import { describe, expect, it } from 'vitest'
import { createId, isId } from './ids'

describe('IDs', () => {
  it('erzeugt IDs mit passendem Präfix', () => {
    const id = createId('page')
    expect(id).toMatch(/^pag_[0-9a-z]{12}$/)
    expect(isId(id)).toBe(true)
    expect(isId(id, 'page')).toBe(true)
    expect(isId(id, 'variable')).toBe(false)
  })

  it('erzeugt keine doppelten IDs', () => {
    const ids = new Set(Array.from({ length: 10_000 }, () => createId('element')))
    expect(ids.size).toBe(10_000)
  })

  it('lehnt ungültige Werte ab', () => {
    expect(isId('Startseite')).toBe(false)
    expect(isId('pag_ABC')).toBe(false)
    expect(isId(42)).toBe(false)
    expect(isId('xyz_4f9k2m8x1q0z')).toBe(false)
  })
})
