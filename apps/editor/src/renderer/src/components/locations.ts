import { isPageLocation, nodeTitle, resolveText, type Id, type UsageLocation } from '@pathwerk/core'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/** Lesbarer Ort einer Formel, z. B. „Shop › Kaufen“, „Logik-Kasten: Genug Geld?“, „Regel: Miete“ */
export function useLocationLabel(): (location: UsageLocation) => string {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  return useCallback(
    (location) => {
      if (!data) return ''
      if (isPageLocation(location)) {
        const page = data.pages.find((p) => p.id === location.pageId)
        const el = page?.elements.find((e) => e.id === location.elementId)
        const label = (el?.props as { label?: unknown } | undefined)?.label
        const name =
          label && typeof label === 'object'
            ? resolveText(label as never, data.project.mainLanguage, data.project.mainLanguage)
            : ''
        const title = el?.name ?? '?'
        return `${page?.name ?? '?'} › ${name && name !== title ? `${title} („${name}“)` : title}`
      }
      if (location.kind === 'project') return t('locations.project')
      if (location.kind === 'object')
        return `${t('locations.object')}: ${data.objects.find((o) => o.id === location.id)?.key ?? '?'}`
      if (location.kind === 'page' && location.where === 'context')
        return `${data.pages.find((p) => p.id === location.id)?.name ?? '?'} › ${t('objects.appliesTo')}`
      if (location.kind === 'page')
        return `${data.pages.find((p) => p.id === location.id)?.name ?? '?'} › ${t(
          location.where === 'music' ? 'locations.pageMusic' : 'locations.pageBackground',
        )}`
      if (location.kind === 'node') {
        const node = data.nodes.find((n) => n.id === location.id)
        return `${t('locations.node')}: ${node ? nodeTitle(node, data.nodes) || node.name : '?'}`
      }
      if (location.kind === 'rule')
        return `${t('locations.rule')}: ${data.rules.find((r) => r.id === location.id)?.name ?? '?'}`
      if (location.kind === 'achievement')
        return `${t('locations.achievement')}: ${
          data.achievements.achievements.find((a) => a.id === location.id)?.key ?? '?'
        }`
      if (location.kind === 'character')
        return `${t('locations.character')}: ${data.characters.find((c) => c.id === location.id)?.key ?? '?'}`
      if (location.kind === 'event')
        return `${t('locations.event')}: ${data.calendar.events.find((e) => e.id === location.id)?.name ?? '?'}`
      return location.kind
    },
    [data, t],
  )
}

/** Zur Stelle springen: Element auf der Seite, Logik-Kasten im Ablauf, Regel oder Ereignis unten. */
export function useGoToLocation(): (location: UsageLocation) => void {
  const ui = useEditorUi()
  return useCallback(
    (location) => {
      if (isPageLocation(location)) {
        ui.setPage(location.pageId)
        if (ui.centerMode === 'flow') ui.setCenterMode('page')
        ui.select([location.elementId])
        return
      }
      if (location.kind === 'page') {
        ui.setPage(location.id as Id)
        if (ui.centerMode === 'flow') ui.setCenterMode('page')
        ui.select([])
        return
      }
      if (location.kind === 'object') {
        ui.setBottomTab('objects')
        ui.setFocus({ kind: 'object', id: location.id as Id })
        return
      }
      if (location.kind === 'project') {
        ui.setRightTab('project')
        return
      }
      if (location.kind === 'achievement') {
        ui.setBottomTab('achievements')
        ui.setFocus({ kind: 'achievement', id: location.id as Id })
        return
      }
      if (location.kind === 'character') {
        ui.setBottomTab('characters')
        return
      }
      if (location.kind === 'node') {
        if (ui.centerMode === 'page') ui.setCenterMode('split')
        ui.selectNode(location.id as Id)
        return
      }
      if (location.kind === 'rule' || location.kind === 'event') {
        ui.setBottomTab(location.kind === 'rule' ? 'rules' : 'calendar')
        ui.setFocus({ kind: location.kind, id: location.id as Id })
      }
    },
    [ui],
  )
}
