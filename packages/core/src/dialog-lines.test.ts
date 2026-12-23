import { describe, expect, it } from 'vitest'
import {
  createDialogBoxLine,
  dialogBoxGone,
  dialogBoxLineIndex,
  elementClickSteps,
  type DialogBoxProps,
} from './dialog'
import { getElementType } from './elements'
import { createElement } from './pages'

const ctx = { language: 'de' as const, orientation: 'landscape' as const }
const errorsOf = (el: { type: string; props: unknown }) =>
  getElementType(el.type)!.validateProps(el.props)

describe('Dialogbox mit weiteren Zeilen (Prüfstein)', () => {
  const box = () => {
    const el = createElement('dialogBox', ctx, { name: 'D' })
    const p = el.props as unknown as DialogBoxProps
    p.text = { de: 'Eins' }
    p.more = [createDialogBoxLine(), createDialogBoxLine()]
    return el
  }

  it('jede weitere Zeile ist ein Klick-Schritt, danach ist Schluss', () => {
    const el = box()
    expect(elementClickSteps(el)).toEqual([1, 2])
    const p = el.props as unknown as DialogBoxProps
    expect(dialogBoxLineIndex(p, 0, 0)).toBe(0)
    expect(dialogBoxLineIndex(p, 0, 2)).toBe(2)
    expect(dialogBoxLineIndex(p, 0, 9)).toBe(2)
  })

  it('erscheint die Box selbst beim Klick 3, folgen die Zeilen bei 4 und 5', () => {
    const el = {
      ...box(),
      animation: { kind: 'fade', delay: 0, duration: 300, trigger: 'click', step: 3 },
    }
    expect(elementClickSteps(el as never)).toEqual([3, 4, 5])
  })

  it('verschwindet beim eingestellten Klick', () => {
    const el = box()
    ;(el.props as unknown as DialogBoxProps).hideStep = 4
    expect(elementClickSteps(el)).toContain(4)
    expect(dialogBoxGone(el, 3)).toBe(false)
    expect(dialogBoxGone(el, 4)).toBe(true)
  })

  it('alte Boxen ohne Zeilen bleiben gültig', () => {
    const el = createElement('dialogBox', ctx, { name: 'D' })
    expect(errorsOf(el)).toEqual([])
    expect(elementClickSteps(el)).toEqual([])
    expect(errorsOf(box())).toEqual([])
  })
})

describe('Verschwinden (Prüfstein)', () => {
  it('Verschwinden beim Klick zählt als Klick-Schritt, nach Zeit nicht', () => {
    const el = createElement('image', ctx, { name: 'Bild' })
    el.animation = { ...el.animation, hide: 'click', hideStep: 2 }
    expect(elementClickSteps(el)).toEqual([2])
    el.animation = { ...el.animation, hide: 'time', hideAfter: 3000 }
    expect(elementClickSteps(el)).toEqual([])
    expect(errorsOf(el)).toEqual([])
  })
})
