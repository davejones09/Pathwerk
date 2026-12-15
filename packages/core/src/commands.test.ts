import { describe, expect, it } from 'vitest'
import { CommandHistory, setFieldCommand } from './commands'

interface State {
  name: string
  count: number
}

const start: State = { name: 'A', count: 0 }

describe('CommandHistory', () => {
  it('führt aus, macht rückgängig und wiederholt', () => {
    const h = new CommandHistory<State>()
    let s = h.execute(start, setFieldCommand('x', start, 'name', 'B'))
    s = h.execute(s, setFieldCommand('y', s, 'count', 5))
    expect(s).toEqual({ name: 'B', count: 5 })

    s = h.undo(s)
    expect(s).toEqual({ name: 'B', count: 0 })
    s = h.undo(s)
    expect(s).toEqual(start)
    expect(h.canUndo).toBe(false)

    s = h.redo(s)
    expect(s.name).toBe('B')
    expect(h.redoLabelKey).toBe('y')
  })

  it('verwirft Wiederholen nach einem neuen Befehl', () => {
    const h = new CommandHistory<State>()
    let s = h.execute(start, setFieldCommand('x', start, 'name', 'B'))
    s = h.undo(s)
    s = h.execute(s, setFieldCommand('z', s, 'name', 'C'))
    expect(h.canRedo).toBe(false)
    expect(s.name).toBe('C')
  })

  it('erkennt ungespeicherte Änderungen', () => {
    const h = new CommandHistory<State>()
    expect(h.isDirty).toBe(false)
    let s = h.execute(start, setFieldCommand('x', start, 'name', 'B'))
    expect(h.isDirty).toBe(true)
    h.markSaved()
    expect(h.isDirty).toBe(false)
    s = h.undo(s)
    expect(h.isDirty).toBe(true)
    s = h.redo(s)
    expect(h.isDirty).toBe(false)
    expect(s.name).toBe('B')
  })

  it('begrenzt die Länge des Verlaufs', () => {
    const h = new CommandHistory<State>(3)
    let s = start
    for (let i = 1; i <= 5; i++) s = h.execute(s, setFieldCommand('c', s, 'count', i))
    for (let i = 0; i < 5; i++) s = h.undo(s)
    expect(s.count).toBe(2)
  })

  it('ändert nichts, wenn es nichts rückgängig zu machen gibt', () => {
    const h = new CommandHistory<State>()
    expect(h.undo(start)).toBe(start)
    expect(h.redo(start)).toBe(start)
  })
})
