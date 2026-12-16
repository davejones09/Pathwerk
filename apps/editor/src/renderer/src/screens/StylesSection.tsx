import {
  STYLED_TYPES,
  moveStyle,
  removeStyle,
  renameStyle,
  styleUsageCount,
  type Style,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { FieldLabel } from '../components/Help'
import { useProject } from '../store/project'

/**
 * Etappe 4½: Button- und Text-Stile im Reiter „Projekt“ verwalten (umbenennen, Reihenfolge, löschen).
 * Das Aussehen eines Stils ändert man am Element: „Stil von diesem Element übernehmen“.
 */
export function StylesSection(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  if (!data) return null
  const all = data.styles.styles

  return (
    <div className="styles-section" data-testid="styles-section">
      <FieldLabel text={t('styles.title')} help={t('help.styles')} />
      {STYLED_TYPES.map((type) => {
        const list = all.filter((s) => s.elementType === type)
        return (
          <div key={type} className="style-group">
            <h4>{t(type === 'button' ? 'styles.buttonStyles' : 'styles.textStyles')}</h4>
            {list.length === 0 && <p className="muted">{t('styles.empty')}</p>}
            <ul className="style-list">
              {list.map((style: Style, i) => (
                <li key={style.id} data-testid="style-item">
                  <input
                    key={style.name}
                    type="text"
                    defaultValue={style.name}
                    aria-label={t('inspector.name')}
                    onBlur={(e) => execute(renameStyle(data, style.id, e.target.value))}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                  {i === 0 && (
                    <span className="template-default" title={t('styles.defaultHint')}>
                      ★
                    </span>
                  )}
                  <small
                    className="muted"
                    title={t('styles.usedBy', { count: styleUsageCount(data, style.id) })}
                  >
                    {styleUsageCount(data, style.id)}
                  </small>
                  <button
                    type="button"
                    className="icon-button small"
                    disabled={i === 0}
                    title={t('styles.moveUp')}
                    onClick={() => execute(moveStyle(data, style.id, all.indexOf(list[i - 1]!)))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="icon-button small"
                    title={t('styles.delete')}
                    onClick={() => execute(removeStyle(data, style.id))}
                    data-testid="style-delete"
                  >
                    🗑
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
      <small className="muted">{t('styles.howTo')}</small>
    </div>
  )
}
