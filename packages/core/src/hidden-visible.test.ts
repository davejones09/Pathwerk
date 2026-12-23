import { describe, expect, it } from 'vitest'
import { isElementVisible } from './flow'
import { createElement } from './pages'

describe('Auge in der Ebenenliste (Prüfstein)', () => {
  it('ausgeblendete Elemente bleiben im Spiel sichtbar', () => {
    const el = {
      ...createElement('text', { language: 'de', orientation: 'landscape' }, { name: 'T' }),
      hidden: true,
    }
    expect(isElementVisible(el, { get: () => undefined } as never)).toBe(true)
    expect(
      isElementVisible({ ...el, visibleIf: 'falsch' }, { get: () => undefined } as never),
    ).toBe(false)
  })
})
