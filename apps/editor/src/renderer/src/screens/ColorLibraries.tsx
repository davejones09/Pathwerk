import {
  addColorLibrary,
  addColorTo,
  changeColorLibrary,
  createColorLibrary,
  removeColorFrom,
  removeColorLibrary,
  renameColorIn,
  type ColorLibrary,
  type Id,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Swatch } from '../components/ColorField'
import { FieldLabel } from '../components/Help'
import { useColors } from '../store/colors'
import { useProject } from '../store/project'

type Scope = 'project' | 'global'

/**
 * Farbbibliotheken anlegen und pflegen. „Nur dieses Projekt“ wird in farben.json gespeichert
 * (rückgängig machbar), „Alle Projekte“ in den Pathwerk-Einstellungen.
 */
export function ColorLibraries(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const colors = useColors()
  const [newName, setNewName] = useState('')
  const [newScope, setNewScope] = useState<Scope>('project')
  if (!data) return null

  const all: { lib: ColorLibrary; scope: Scope }[] = [
    ...data.colors.libraries.map((lib) => ({ lib, scope: 'project' as const })),
    ...colors.globalLibraries.map((lib) => ({ lib, scope: 'global' as const })),
  ]

  function change(
    lib: ColorLibrary,
    scope: Scope,
    fn: (l: ColorLibrary) => ColorLibrary,
    labelKey?: string,
  ): void {
    if (scope === 'global') colors.changeGlobal(lib.id, fn)
    else if (data) execute(changeColorLibrary(data, lib.id, fn, labelKey))
  }

  function remove(lib: ColorLibrary, scope: Scope): void {
    if (scope === 'global') colors.removeGlobal(lib.id)
    else if (data) execute(removeColorLibrary(data, lib.id))
  }

  /** Bibliothek zwischen „nur dieses Projekt“ und „alle Projekte“ verschieben. */
  function moveScope(lib: ColorLibrary, from: Scope): void {
    if (!data) return
    if (from === 'project') {
      colors.addGlobal(lib)
      execute(removeColorLibrary(data, lib.id))
    } else {
      execute(addColorLibrary(data, lib))
      colors.removeGlobal(lib.id)
    }
  }

  function create(): void {
    if (!data || newName.trim() === '') return
    const lib = createColorLibrary(newName)
    if (newScope === 'global') colors.addGlobal(lib)
    else execute(addColorLibrary(data, lib))
    setNewName('')
  }

  return (
    <div className="form compact color-libraries" data-testid="color-libraries">
      <h3>
        <FieldLabel text={t('colors.libraries')} help={t('help.colorLibraries')} />
      </h3>
      {all.length === 0 && <p className="muted">{t('colors.noLibraries')}</p>}
      {all.map(({ lib, scope }) => (
        <div key={lib.id} className="library-card" data-testid="library-card">
          <div className="library-head">
            <input
              type="text"
              className="library-name"
              key={lib.name}
              defaultValue={lib.name}
              aria-label={t('colors.libraryName')}
              onBlur={(e) => {
                const name = e.target.value.trim()
                if (name && name !== lib.name)
                  change(lib, scope, (l) => ({ ...l, name }), 'commands.renameColorLibrary')
                else e.target.value = lib.name
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            <button
              type="button"
              className="icon-button small"
              title={t('colors.deleteLibrary')}
              aria-label={t('colors.deleteLibrary')}
              onClick={() => remove(lib, scope)}
            >
              ×
            </button>
          </div>
          <select
            value={scope}
            onChange={() => moveScope(lib, scope)}
            aria-label={t('colors.scope')}
            data-testid="library-scope"
          >
            <option value="project">{t('colors.scopeProject')}</option>
            <option value="global">{t('colors.scopeGlobal')}</option>
          </select>
          <ul className="library-colors">
            {lib.colors.map((c) => (
              <li key={c.id}>
                <Swatch color={c.value} />
                <input
                  type="text"
                  key={c.name}
                  defaultValue={c.name}
                  placeholder={c.value}
                  aria-label={t('colors.colorName')}
                  onBlur={(e) =>
                    e.target.value !== c.name &&
                    change(lib, scope, (l) => renameColorIn(l, c.id as Id, e.target.value))
                  }
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
                <button
                  type="button"
                  className="icon-button small"
                  aria-label={t('colors.removeColor')}
                  title={t('colors.removeColor')}
                  onClick={() => change(lib, scope, (l) => removeColorFrom(l, c.id as Id))}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <label className="add-color">
            <span>+ {t('colors.addColor')}</span>
            <input
              type="color"
              defaultValue="#c25a12"
              onBlur={(e) =>
                change(
                  lib,
                  scope,
                  (l) => addColorTo(l, e.target.value),
                  'commands.addColorToLibrary',
                )
              }
              data-testid="library-add-color"
            />
          </label>
        </div>
      ))}
      <div className="new-library">
        <input
          type="text"
          value={newName}
          placeholder={t('colors.newLibraryPlaceholder')}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && create()}
          data-testid="new-library-name"
        />
        <select
          value={newScope}
          onChange={(e) => setNewScope(e.target.value as Scope)}
          aria-label={t('colors.scope')}
        >
          <option value="project">{t('colors.scopeProject')}</option>
          <option value="global">{t('colors.scopeGlobal')}</option>
        </select>
        <button
          type="button"
          className="btn small"
          disabled={newName.trim() === ''}
          onClick={create}
          data-testid="create-library"
        >
          {t('colors.createLibrary')}
        </button>
      </div>
    </div>
  )
}
