import {
  addStyleFromElement,
  isTemplateId,
  resetElementsToStyle,
  resetToTemplate,
  setElementsStyle,
  STYLED_TYPES,
  updateStyleFromElement,
  type Id,
  type PageElement,
  type StyledElementType,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FieldLabel } from '../../components/Help'
import { useEditorUi } from '../../store/editor-ui'
import { useProject } from '../../store/project'

/** Anzeigenamen der Stil-Eigenschaften (für „Abweichend: …“) */
const KEY_LABELS: Record<string, string> = {
  fontFamily: 'inspector.font',
  fontSize: 'inspector.fontSize',
  color: 'inspector.color',
  bold: 'inspector.bold',
  italic: 'inspector.italic',
  shadow: 'inspector.shadow',
  align: 'inspector.align',
  verticalAlign: 'inspector.verticalAlign',
  lineHeight: 'inspector.lineHeight',
  backgroundColor: 'inspector.backgroundColor',
  padding: 'inspector.padding',
  borderRadius: 'inspector.radius',
  borderWidth: 'inspector.borderWidth',
  normal: 'inspector.state_normal',
  hover: 'inspector.state_hover',
  pressed: 'inspector.state_pressed',
  disabled: 'inspector.state_disabled',
}

/** Stil eines Buttons oder Texts wählen, zurücksetzen, übernehmen oder neu anlegen. */
export function StyleSection({
  element,
  boardId,
}: {
  element: PageElement
  boardId: Id
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const [naming, setNaming] = useState(false)
  if (!data || !STYLED_TYPES.includes(element.type as StyledElementType)) return null
  const styles = data.styles.styles.filter((s) => s.elementType === element.type)
  const styleId = (element.props['styleId'] as Id | null) ?? null
  const overrides = (element.props['styleOverrides'] as string[] | undefined) ?? []

  return (
    <div className="inspector-section style-section" data-testid="style-section">
      <label className="field">
        <FieldLabel
          text={t('styles.style')}
          help={t(element.type === 'button' ? 'help.buttonStyle' : 'help.textStyleSheet')}
        />
        <select
          value={styleId ?? ''}
          onChange={(e) =>
            execute(
              setElementsStyle(data, boardId, [element.id], (e.target.value || null) as Id | null),
            )
          }
          data-testid="style-select"
        >
          <option value="">{t('styles.none')}</option>
          {styles.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {styleId && overrides.length > 0 && (
        <>
          <small className="muted" data-testid="style-overrides">
            {t('styles.overridden', {
              list: overrides.map((k) => t(KEY_LABELS[k] ?? k)).join(', '),
            })}
          </small>
          <div className="button-row">
            <button
              type="button"
              className="btn small"
              onClick={() => execute(resetElementsToStyle(data, boardId, [element.id]))}
              data-testid="style-reset"
            >
              {t('styles.reset')}
            </button>
            <button
              type="button"
              className="btn small"
              onClick={() => execute(updateStyleFromElement(data, boardId, element.id))}
              data-testid="style-update"
            >
              {t('styles.updateFromElement')}
            </button>
          </div>
        </>
      )}
      {naming ? (
        <input
          type="text"
          autoFocus
          placeholder={t('styles.newNamePlaceholder')}
          data-testid="style-new-name"
          onBlur={(e) => {
            setNaming(false)
            const name = e.target.value.trim()
            if (!name) return
            const result = addStyleFromElement(data, boardId, element.id, name)
            if (result) execute(result.command)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.currentTarget.value = ''
              e.currentTarget.blur()
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="btn small"
          onClick={() => setNaming(true)}
          data-testid="style-new"
        >
          + {t('styles.newFromElement')}
        </button>
      )}
    </div>
  )
}

/** Hinweis an Elementen, die aus einer Layout-Vorlage kommen. */
export function TemplateInfo({
  element,
  boardId,
}: {
  element: PageElement
  boardId: Id
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const setPage = useEditorUi((s) => s.setPage)
  if (!data || !element.fromTemplate || isTemplateId(boardId)) return null
  const page = data.pages.find((p) => p.id === boardId)
  const template = data.templates.find((tpl) => tpl.id === page?.templateId)
  if (!template) return null
  const detached = element.fromTemplate.detached

  return (
    <div className="template-info" data-testid="template-info">
      <span>
        {detached
          ? t('templates.elementDetached', { name: template.name })
          : t('templates.elementLinked', { name: template.name })}
      </span>
      {!detached && element.locked && <small className="muted">{t('templates.unlockHint')}</small>}
      <div className="button-row">
        {detached && (
          <button
            type="button"
            className="btn small"
            onClick={() => execute(resetToTemplate(data, boardId, [element.id]))}
            data-testid="template-reset"
          >
            {t('templates.reset')}
          </button>
        )}
        <button type="button" className="btn small" onClick={() => setPage(template.id)}>
          {t('templates.edit')}
        </button>
      </div>
    </div>
  )
}
