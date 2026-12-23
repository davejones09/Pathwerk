import { describe, expect, it } from 'vitest'
import { continueWait, enterTarget, startGame } from './flow'
import { createNode, type LogicNode } from './nodes'
import { createPage } from './pages'
import { emptyProjectData } from './project-defaults'
import { createProject } from './project'

function setup() {
  const data = emptyProjectData(createProject({ name: 'Test' }))
  const a = createPage('A')
  const b = createPage('B')
  const wait: LogicNode = createNode(data, 'wait', 'Warten')
  ;(wait.props as { seconds: string }).seconds = '1.5'
  wait.next['out'] = { kind: 'page', pageId: b.id }
  a.onEnter = { kind: 'node', nodeId: wait.id }
  return { data: { ...data, pages: [a, b], nodes: [wait] }, a, b, wait }
}

describe('Beim Betreten + Warten (Prüfstein)', () => {
  it('Startseite startet ihren Kasten, Warten hält an und geht danach weiter', () => {
    const { data, a, b, wait } = setup()
    const s = startGame(data, a.id)
    expect(s.pageId).toBe(a.id)
    expect(s.wait).toMatchObject({ nodeId: wait.id, ms: 1500 })
    const next = continueWait(data, s)
    expect(next.pageId).toBe(b.id)
    expect(next.wait).toBeUndefined()
  })

  it('Seitenwechsel beendet ein laufendes Warten', () => {
    const { data, a, b } = setup()
    const s = startGame(data, a.id)
    const moved = enterTarget(data, s, { kind: 'page', pageId: b.id })
    expect(moved.wait).toBeUndefined()
  })
})
