import { resolveText, type Id } from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'
import { FieldLabel } from './Help'

/**
 * „Gilt für“ (Personen, Orte & Objekte): Objekt wählen, dessen Felder hier kurz heißen.
 * Leer = das aktuelle Objekt (zuletzt angeklickt bzw. wie die Seite / der Kasten).
 */
export function ObjectSelect({
  value,
  onChange,
  emptyLabel,
  help,
  label,
  testId,
}: {
  value: Id | null | undefined
  onChange: (id: Id | null) => void
  emptyLabel?: string
  help?: string
  label?: string
  testId?: string
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  const lang = useEditorUi((s) => s.contentLanguage)
  if (!data || data.objects.length === 0) return null
  const main = lang ?? data.project.mainLanguage
  const missing = !!value && !data.objects.some((o) => o.id === value)
  return (
    <label className="field">
      <FieldLabel text={label ?? t('objects.appliesTo')} help={help ?? t('help.appliesTo')} />
      <select
        value={value ?? ''}
        onChange={(e) => onChange((e.target.value || null) as Id | null)}
        className={missing ? 'needs-target' : ''}
        data-testid={testId}
      >
        <option value="">{emptyLabel ?? t('objects.currentObject')}</option>
        {data.objectTypes.map((type) => (
          <optgroup key={type.id} label={`${type.icon} ${type.name}`}>
            {data.objects
              .filter((o) => o.typeId === type.id)
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {resolveText(o.name, main, data.project.mainLanguage) || o.key} ({o.key})
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {missing && <small className="message warning small">{t('objects.contextMissing')}</small>}
    </label>
  )
}
