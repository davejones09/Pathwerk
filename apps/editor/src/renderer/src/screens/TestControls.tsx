import {
  checkFlow,
  checkProjectFormulas,
  checkMedia,
  checkObjects,
  checkChapters,
  isTextLinkButtonId,
  pageButtons,
  LINK_ID_SEPARATOR,
  tabName,
  tabOfItem,
  type Language,
  effectiveStartPage,
  nodeOutputs,
  isTemplateId,
  resolveText,
  type FlowIssue,
  type Id,
} from '@pathwerk/core'
import { nodeTitle, useOutputLabel } from '../flow/NodeProperties'
import { useGoToLocation, useLocationLabel } from '../components/locations'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Modal } from '../components/Modal'
import { Popover } from '../components/Popover'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/** Nur echte Fehler halten ▶ Testen auf – „unerreichbare Seite“ ist bloß ein Hinweis. */
const BLOCKING: FlowIssue['kind'][] = ['noPages', 'noStartPage']

function useLiveTestUpdates(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(false)
  useEffect(() => window.pathwerk?.test.onClosed(() => setOpen(false)), [])
  // Solange getestet wird: jede Änderung ans Test-Fenster schicken
  useEffect(() => {
    if (!open) return
    return useProject.subscribe((s, prev) => {
      if (s.data && s.data !== prev.data) window.pathwerk?.test.update(s.data)
    })
  }, [open])
  return [open, setOpen]
}

/** ▶ Testen (mit Auswahl „ab Spielstart / ab dieser Seite“) und Prüfen. */
export function TestControls(): React.JSX.Element {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [checkOpen, setCheckOpen] = useState(false)
  const menuAnchor = useRef<HTMLButtonElement>(null)
  const [live, setLive] = useLiveTestUpdates()
  const startRef = useRef<(from: 'start' | 'current') => void>(() => undefined)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (
        e.key === 'F5' &&
        (e.ctrlKey || e.metaKey) &&
        !document.querySelector('.modal-backdrop')
      ) {
        e.preventDefault()
        startRef.current(e.shiftKey ? 'current' : 'start')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  function start(from: 'start' | 'current'): void {
    setMenuOpen(false)
    const { data, dir } = useProject.getState()
    if (!data || !dir) return
    const issues = checkFlow(data).filter((i) => BLOCKING.includes(i.kind))
    const currentPageId = useEditorUi.getState().currentPageId
    if (from === 'start' && issues.length > 0) {
      setCheckOpen(true)
      return
    }
    if (from === 'current' && !currentPageId) return
    void window.pathwerk?.test
      .open({
        dir,
        data,
        // Vorlagen sind keine Spielseiten – dann ab Spielstart
        startPageId: from === 'current' && !isTemplateId(currentPageId) ? currentPageId : null,
      })
      .then(() => setLive(true))
  }

  useEffect(() => {
    startRef.current = start
  })

  return (
    <>
      <span className="split-button">
        <button
          type="button"
          className={live ? 'tool play active' : 'tool play'}
          onClick={() => start('start')}
          title={`${t('toolbar.testHint')} (Strg+F5)`}
          data-testid="test-start"
        >
          <span aria-hidden="true">▶</span> {t('toolbar.test')}
        </button>
        <button
          ref={menuAnchor}
          type="button"
          className="tool play caret"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label={t('toolbar.testOptions')}
          title={t('toolbar.testOptions')}
          data-testid="test-menu"
        >
          ▾
        </button>
      </span>
      {menuOpen && (
        <Popover
          anchor={menuAnchor}
          onClose={() => setMenuOpen(false)}
          width={260}
          testId="test-options"
        >
          <button type="button" className="menu-item" onClick={() => start('start')}>
            {t('toolbar.testFromStart')}
          </button>
          <button
            type="button"
            className="menu-item"
            onClick={() => start('current')}
            disabled={!useEditorUi.getState().currentPageId}
            data-testid="test-from-current"
          >
            {t('toolbar.testFromCurrent')}
          </button>
        </Popover>
      )}
      <button
        type="button"
        className="tool"
        onClick={() => setCheckOpen(true)}
        title={t('toolbar.checkHint')}
        data-testid="check"
      >
        {t('toolbar.check')}
      </button>
      {checkOpen && <CheckDialog onClose={() => setCheckOpen(false)} />}
    </>
  )
}

function CheckDialog({ onClose }: { onClose: () => void }): React.JSX.Element | null {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  const { setPage, select, setCenterMode, centerMode, contentLanguage, selectNode } = useEditorUi()
  const outputLabel = useOutputLabel()
  const { i18n } = useTranslation()
  const goTo = useGoToLocation()
  const where = useLocationLabel()
  if (!data) return null
  const issues = checkFlow(data)
  const formulaIssues = checkProjectFormulas(data, i18n.language as Language)
  const mediaIssues = checkMedia(data)
  const objectIssues = checkObjects(data)
  const chapterIssues = checkChapters(data)
  const itemName = (id: string): string =>
    data.pages.find((p) => p.id === id)?.name ?? nodeName(id as Id)
  const language = contentLanguage ?? data.project.mainLanguage
  const pageName = (id: Id): string => data.pages.find((p) => p.id === id)?.name ?? '?'
  // Name wie in der Ebenenliste, die Beschriftung für den Spieler in Klammern
  const elementName = (pageId: Id, id: Id): string => {
    const page = data.pages.find((p) => p.id === pageId)
    // Text-Buttons haben die ID „Text~Link“ – Name „Text › Beschriftung“
    const el = isTextLinkButtonId(id)
      ? page && pageButtons(page).find((b) => b.id === id)
      : page?.elements.find((e) => e.id === id)
    if (!el) return '?'
    const label = (el.props as { label?: unknown }).label
    const text =
      label && typeof label === 'object'
        ? resolveText(label as never, language, data.project.mainLanguage)
        : ''
    return text && text !== el.name ? `${el.name} („${text}“)` : el.name
  }
  const start = effectiveStartPage(data)
  const nodeName = (id: Id): string => {
    const node = data.nodes.find((n) => n.id === id)
    return node ? nodeTitle(node, data.nodes) || node.name : '?'
  }
  const nodeOutputName = (id: Id, output: string): string => {
    const node = data.nodes.find((n) => n.id === id)
    const o = node && nodeOutputs(node, data, language).find((x) => x.id === output)
    return o ? outputLabel(o) : output
  }

  function jump(issue: FlowIssue): void {
    if (issue.kind === 'noStartPage' || issue.kind === 'noPages') {
      if (centerMode === 'page') setCenterMode('split')
    } else if ('nodeId' in issue) {
      if (centerMode === 'page') setCenterMode('split')
      selectNode(issue.nodeId)
    } else {
      setPage(issue.pageId)
      if (centerMode === 'flow') setCenterMode('split')
      if ('elementId' in issue) select([issue.elementId.split(LINK_ID_SEPARATOR)[0] as Id])
    }
    onClose()
  }

  function text(issue: FlowIssue): string {
    switch (issue.kind) {
      case 'noPages':
        return t('check.noPages')
      case 'noStartPage':
        return t('check.noStartPage')
      case 'buttonWithoutTarget':
        return t('check.buttonWithoutTarget', {
          button: elementName(issue.pageId, issue.elementId),
          page: pageName(issue.pageId),
        })
      case 'targetMissing':
        return t('check.targetMissing', {
          button: elementName(issue.pageId, issue.elementId),
          page: pageName(issue.pageId),
        })
      case 'doubleTime':
        return t('check.doubleTime', {
          button: elementName(issue.pageId, issue.elementId),
          page: pageName(issue.pageId),
        })
      case 'unreachablePage':
        return t('check.unreachablePage', { page: pageName(issue.pageId) })
      case 'nodeOutputOpen':
        return t('check.nodeOutputOpen', {
          node: nodeName(issue.nodeId),
          output: nodeOutputName(issue.nodeId, issue.output),
        })
      case 'nodeTargetMissing':
        return t('check.nodeTargetMissing', {
          node: nodeName(issue.nodeId),
          output: nodeOutputName(issue.nodeId, issue.output),
        })
      case 'jumpWithoutLanding':
        return t('check.jumpWithoutLanding')
      case 'randomSum':
        return t('check.randomSum', { node: nodeName(issue.nodeId), sum: issue.sum })
      case 'calcIncomplete':
        return t('check.calcIncomplete', { node: nodeName(issue.nodeId), row: issue.row })
    }
  }

  return (
    <Modal
      title={t('check.title')}
      onClose={onClose}
      testId="check-dialog"
      footer={
        <button type="button" className="btn primary" onClick={onClose}>
          {t('common.close')}
        </button>
      }
    >
      {issues.length === 0 &&
      formulaIssues.length === 0 &&
      mediaIssues.length === 0 &&
      objectIssues.length === 0 &&
      chapterIssues.length === 0 ? (
        <p className="message success" data-testid="check-ok">
          {t('check.allGood', { count: data.pages.length, start: start ? start.name : '' })}
        </p>
      ) : (
        <>
          <p className="muted">
            {t('check.intro', {
              count:
                issues.length +
                formulaIssues.length +
                mediaIssues.length +
                objectIssues.length +
                chapterIssues.length,
            })}
          </p>
          <ul className="check-list">
            {issues.map((issue, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={BLOCKING.includes(issue.kind) ? 'check-issue error' : 'check-issue'}
                  onClick={() => jump(issue)}
                  data-testid="check-issue"
                >
                  <span aria-hidden="true">{BLOCKING.includes(issue.kind) ? '⛔' : '⚠'}</span>{' '}
                  {text(issue)}
                </button>
              </li>
            ))}
            {chapterIssues.map((issue, i) => (
              <li key={`c${i}`}>
                <button
                  type="button"
                  className="check-issue"
                  onClick={() => {
                    if (issue.kind === 'chapterNode') {
                      if (centerMode === 'page') setCenterMode('split')
                      selectNode(issue.nodeId)
                    } else {
                      setPage(issue.pageId)
                      if (centerMode === 'flow') setCenterMode('split')
                      select([issue.elementId.split(LINK_ID_SEPARATOR)[0] as Id])
                    }
                    onClose()
                  }}
                  data-testid="check-chapter-issue"
                >
                  <span aria-hidden="true">⚠</span>{' '}
                  {issue.kind === 'chapterButton'
                    ? t('check.chapterButton', {
                        button: elementName(issue.pageId, issue.elementId),
                        page: pageName(issue.pageId),
                        target: itemName(issue.targetId),
                        chapter: tabName(data.flow, tabOfItem(data.flow, issue.targetId)),
                      })
                    : t('check.chapterNode', {
                        node: nodeName(issue.nodeId),
                        target: itemName(issue.targetId),
                        chapter: tabName(data.flow, tabOfItem(data.flow, issue.targetId)),
                      })}
                </button>
              </li>
            ))}
            {formulaIssues.map((issue, i) => (
              <li key={`f${i}`}>
                <button
                  type="button"
                  className="check-issue"
                  onClick={() => {
                    goTo(issue.location)
                    onClose()
                  }}
                  data-testid="check-formula-issue"
                >
                  <span aria-hidden="true">⚠</span>{' '}
                  {t('check.formula', { where: where(issue.location), message: issue.message })}
                  <code className="check-src">{issue.src}</code>
                </button>
              </li>
            ))}
            {mediaIssues.map((issue, i) => (
              <li key={`m${i}`}>
                <button
                  type="button"
                  className="check-issue"
                  onClick={() => {
                    goTo(issue.location)
                    onClose()
                  }}
                  data-testid="check-media-issue"
                >
                  <span aria-hidden="true">⚠</span>{' '}
                  {t(`check.media.${issue.kind}`, {
                    where: where(issue.location),
                    media: t(`check.media.kind.${issue.media}`),
                  })}
                </button>
              </li>
            ))}
            {objectIssues.map((issue, i) => (
              <li key={`o${i}`}>
                <button
                  type="button"
                  className="check-issue"
                  onClick={() => {
                    goTo(issue.location)
                    onClose()
                  }}
                  data-testid="check-object-issue"
                >
                  <span aria-hidden="true">⚠</span>{' '}
                  {t(`check.objects.${issue.kind}`, { where: where(issue.location) })}
                </button>
              </li>
            ))}
          </ul>
          <p className="small-text muted">{t('check.clickHint')}</p>
        </>
      )}
    </Modal>
  )
}
