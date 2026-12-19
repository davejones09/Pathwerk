import { AssetPicker } from '../components/AssetPicker'
import {
  addObject,
  addObjectType,
  createField,
  createGameObject,
  createImageFolder,
  createObjectType,
  fieldNameProblem,
  FIELD_KINDS,
  moveObject,
  objectKeyProblem,
  objectsOfType,
  removeObject,
  removeObjectType,
  resolveText,
  storedValue,
  suggestKey,
  updateObject,
  updateObjectType,
  type FieldKind,
  type GameObject,
  type Id,
  type ImageFolder,
  type ObjectField,
  type ObjectType,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TextField } from '../components/Fields'
import { FieldLabel, Help } from '../components/Help'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'

/**
 * Reiter „Objekte“ unten (Personen, Orte & Objekte): links die Arten, daneben die Objekte der
 * gewählten Art, rechts das Bearbeiten (Felder der Art oder ein Objekt).
 */
export function ObjectsPanel(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const lang = useEditorUi((s) => s.contentLanguage)
  const [picked, setPicked] = useState<{ typeId: Id | null; objectId: Id | null }>({
    typeId: null,
    objectId: null,
  })
  // Etappe 6c: Tabellenansicht aller Objekte einer Art
  const [table, setTable] = useState(false)
  const focus = useEditorUi((s) => s.focus)
  const setFocus = useEditorUi((s) => s.setFocus)
  if (!data) return null
  // Aus „Prüfen“ angesprungen? Dann dieses Objekt zeigen
  const focused = focus?.kind === 'object' ? data.objects.find((o) => o.id === focus.id) : undefined
  const typeId = focused ? focused.typeId : picked.typeId
  const objectId = focused ? focused.id : picked.objectId
  const setTypeId = (id: Id | null): void => {
    setFocus(null)
    setPicked((p) => ({ ...p, typeId: id }))
  }
  const setObjectId = (id: Id | null): void => {
    setFocus(null)
    setTable(false)
    setPicked({ typeId, objectId: id })
  }
  const main = lang ?? data.project.mainLanguage
  const type = data.objectTypes.find((x) => x.id === typeId) ?? data.objectTypes[0] ?? null
  const objects = type ? objectsOfType(data, type.id) : []
  const object = objects.find((o) => o.id === objectId) ?? null

  function addType(): void {
    if (!data) return
    const ty = createObjectType(`${t('objects.newType')} ${data.objectTypes.length + 1}`)
    execute(addObjectType(data, ty))
    setTypeId(ty.id)
    setObjectId(null)
  }

  function addObj(): void {
    if (!data || !type) return
    const name = `${type.name} ${objects.length + 1}`
    const key = suggestKey(name, (k) => objectKeyProblem(data, k) !== null)
    const o = createGameObject(type, key, name, main)
    execute(addObject(data, o))
    setObjectId(o.id)
  }

  return (
    <div className="objects-panel" data-testid="objects-panel">
      <div className="events-list">
        <div className="row-head">
          <FieldLabel text={t('objects.types')} help={t('help.objectTypes')} />
        </div>
        <button
          type="button"
          className="btn primary small"
          onClick={addType}
          data-testid="add-type"
        >
          + {t('objects.addType')}
        </button>
        {data.objectTypes.length === 0 && (
          <p className="muted small-text">{t('objects.noTypes')}</p>
        )}
        <ul>
          {data.objectTypes.map((ty) => (
            <li key={ty.id}>
              <button
                type="button"
                className={ty.id === type?.id ? 'event-item active' : 'event-item'}
                onClick={() => {
                  // Beides in einem Schritt – sonst überschrieb setObjectId die neue Art mit der alten
                  setFocus(null)
                  setTable(false)
                  setPicked({ typeId: ty.id, objectId: null })
                }}
                data-testid="type-item"
              >
                <strong>
                  {ty.icon} {ty.name}
                </strong>
                <small className="muted">
                  {t('objects.count', { count: objectsOfType(data, ty.id).length })}
                </small>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="events-list">
        {type && (
          <>
            <button
              type="button"
              className={!object ? 'event-item active' : 'event-item'}
              onClick={() => setObjectId(null)}
              data-testid="edit-type"
            >
              <strong>⚙ {t('objects.fieldsOf', { type: type.name })}</strong>
              <small className="muted">
                {t('objects.fieldCount', { count: type.fields.length })}
              </small>
            </button>
            <button
              type="button"
              className={table && !object ? 'event-item active' : 'event-item'}
              onClick={() => {
                setObjectId(null)
                setTable(true)
              }}
              data-testid="objects-table"
              title={t('help.objectsTable')}
            >
              <strong>▦ {t('objects.table')}</strong>
              <small className="muted">{t('objects.tableHint')}</small>
            </button>
            <button
              type="button"
              className="btn primary small"
              onClick={addObj}
              data-testid="add-object"
            >
              + {t('objects.addObject', { type: type.name })}
            </button>
            <ul>
              {objects.map((o) => (
                <li key={o.id}>
                  <button
                    type="button"
                    className={o.id === object?.id ? 'event-item active' : 'event-item'}
                    onClick={() => setObjectId(o.id)}
                    data-testid="object-item"
                  >
                    <strong>{resolveText(o.name, main, data.project.mainLanguage) || o.key}</strong>
                    <small className="muted">{o.key}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {type && !object && !table && <TypeEditor key={type.id} type={type} />}
      {type && !object && table && <ObjectsTable key={type.id} type={type} />}
      {type && object && (
        <ObjectEditor
          key={object.id}
          type={type}
          object={object}
          onRemoved={() => setObjectId(null)}
        />
      )}
    </div>
  )
}

const KIND_LABEL: Record<FieldKind, string> = {
  number: 'objects.kind_number',
  text: 'objects.kind_text',
  bool: 'objects.kind_bool',
}

/** Felder einer Art: Name, Art, fest / ändert sich im Spiel, Startwert */
function TypeEditor({ type }: { type: ObjectType }): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const [problem, setProblem] = useState<string | null>(null)
  if (!data) return null
  const set = (change: Partial<ObjectType>): void => {
    const cmd = updateObjectType(useProject.getState().data!, type.id, change)
    if (cmd) execute(cmd)
  }
  const setField = (field: ObjectField, change: Partial<ObjectField>): void => {
    if (change.name !== undefined) {
      const p = fieldNameProblem(type, change.name, field.id)
      if (p) {
        setProblem(t(`objects.nameProblem_${p}`, { name: change.name }))
        return
      }
      change.name = change.name.trim()
    }
    setProblem(null)
    const merged = { ...field, ...change }
    if (change.kind && change.kind !== field.kind)
      merged.initial = change.kind === 'number' ? 0 : change.kind === 'bool' ? false : ''
    set({ fields: type.fields.map((f) => (f.id === field.id ? merged : f)) })
  }
  const used = objectsOfType(data, type.id).length

  return (
    <div className="event-editor form compact" data-testid="type-editor">
      <div className="event-head">
        <label className="field narrow">
          <FieldLabel text={t('objects.icon')} />
          <input
            key={type.icon}
            defaultValue={type.icon}
            maxLength={4}
            onBlur={(e) => set({ icon: e.currentTarget.value.trim() || '📦' })}
            data-testid="type-icon"
          />
        </label>
        <TextField
          label={t('objects.typeName')}
          value={type.name}
          onCommit={(name) => set({ name: name.trim() || type.name })}
          testId="type-name"
        />
        <button
          type="button"
          className="btn danger-outline small"
          disabled={used > 0}
          title={used > 0 ? t('objects.typeInUse') : undefined}
          onClick={() => {
            const cmd = removeObjectType(data, type.id)
            if (cmd) execute(cmd)
          }}
          data-testid="remove-type"
        >
          🗑 {t('objects.removeType')}
        </button>
      </div>
      <FieldLabel text={t('objects.fields')} help={t('help.objectFields')} />
      {problem && <p className="message warning small">{problem}</p>}
      <table className="fields-table">
        <thead>
          <tr>
            <th>{t('objects.fieldName')}</th>
            <th>{t('objects.fieldKind')}</th>
            <th>
              {t('objects.fieldMode')} <Help text={t('help.objectFieldMode')} />
            </th>
            <th>{t('objects.fieldInitial')}</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {type.fields.map((f, i) => (
            <tr key={f.id} data-testid="field-row">
              <td>
                <input
                  key={f.name}
                  defaultValue={f.name}
                  onBlur={(e) =>
                    e.currentTarget.value !== f.name && setField(f, { name: e.currentTarget.value })
                  }
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  data-testid={`field-name-${i}`}
                />
              </td>
              <td>
                <select
                  value={f.kind}
                  onChange={(e) => setField(f, { kind: e.target.value as FieldKind })}
                  data-testid={`field-kind-${i}`}
                >
                  {FIELD_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(KIND_LABEL[k])}
                    </option>
                  ))}
                </select>
              </td>
              <td>
                <select
                  value={f.mode}
                  onChange={(e) => setField(f, { mode: e.target.value as ObjectField['mode'] })}
                  data-testid={`field-mode-${i}`}
                >
                  <option value="fixed">{t('objects.mode_fixed')}</option>
                  <option value="state">{t('objects.mode_state')}</option>
                </select>
              </td>
              <td>
                <ValueInput
                  kind={f.kind}
                  value={f.initial}
                  onCommit={(initial) => setField(f, { initial })}
                  testId={`field-initial-${i}`}
                />
              </td>
              <td>
                <button
                  type="button"
                  className="icon-button small"
                  title={t('objects.removeField')}
                  onClick={() => set({ fields: type.fields.filter((x) => x.id !== f.id) })}
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        className="btn small"
        onClick={() => {
          let n = type.fields.length + 1
          while (fieldNameProblem(type, `feld${n}`)) n++
          set({ fields: [...type.fields, createField(`feld${n}`)] })
        }}
        data-testid="add-field"
      >
        + {t('objects.addField')}
      </button>
      <p className="muted small-text">{t('objects.fieldsHint')}</p>
    </div>
  )
}

/** Eingabe passend zur Art eines Feldes */
function ValueInput({
  kind,
  value,
  onCommit,
  testId,
}: {
  kind: FieldKind
  value: unknown
  onCommit: (v: number | string | boolean) => void
  testId?: string
}): React.JSX.Element {
  if (kind === 'bool')
    return (
      <input
        type="checkbox"
        checked={value === true}
        onChange={(e) => onCommit(e.target.checked)}
        data-testid={testId}
      />
    )
  return (
    <input
      key={String(value)}
      type={kind === 'number' ? 'number' : 'text'}
      defaultValue={String(value ?? '')}
      onBlur={(e) => {
        const raw = e.currentTarget.value
        const next = kind === 'number' ? Number(raw) || 0 : raw
        if (next !== value) onCommit(next)
      }}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      data-testid={testId}
    />
  )
}

/** Etappe 6c: alle Objekte einer Art wie in Excel – Name, Kurzname und jedes Feld */
function ObjectsTable({ type }: { type: ObjectType }): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, execute } = useProject()
  const lang = useEditorUi((s) => s.contentLanguage)
  const [problem, setProblem] = useState<string | null>(null)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  const objects = objectsOfType(data, type.id)
  const set = (object: GameObject, change: Partial<GameObject>): void => {
    const cmd = updateObject(useProject.getState().data!, object.id, change)
    if (cmd) execute(cmd)
  }
  return (
    <div className="event-editor objects-table-wrap" data-testid="objects-table-view">
      <FieldLabel text={t('objects.tableOf', { type: type.name })} help={t('help.objectsTable')} />
      {problem && <p className="message warning small">{problem}</p>}
      {objects.length === 0 ? (
        <p className="muted small-text">{t('objects.tableEmpty')}</p>
      ) : (
        <table className="objects-table">
          <thead>
            <tr>
              <th>{t('objects.name')}</th>
              <th>{t('objects.key')}</th>
              {type.fields.map((f) => (
                <th
                  key={f.id}
                  title={t(f.mode === 'state' ? 'objects.mode_state' : 'objects.mode_fixed')}
                >
                  {f.name}
                  {f.mode === 'state' ? ' ⟳' : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {objects.map((o, row) => (
              <tr key={o.id} data-testid="objects-table-row">
                <td>
                  <input
                    key={`${o.id}-${resolveText(o.name, main, main)}`}
                    defaultValue={o.name[main] ?? ''}
                    onBlur={(e) =>
                      e.currentTarget.value !== (o.name[main] ?? '') &&
                      set(o, { name: { ...o.name, [main]: e.currentTarget.value } })
                    }
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    data-testid={`objects-table-name-${row}`}
                  />
                </td>
                <td>
                  <input
                    key={`${o.id}-${o.key}`}
                    defaultValue={o.key}
                    onBlur={(e) => {
                      const key = e.currentTarget.value.trim()
                      if (key === o.key) return
                      const p = objectKeyProblem(data, key, o.id)
                      if (p) {
                        setProblem(t(`objects.keyProblem_${p}`, { name: key }))
                        e.currentTarget.value = o.key
                        return
                      }
                      setProblem(null)
                      set(o, { key })
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                </td>
                {type.fields.map((f) => (
                  <td key={f.id}>
                    <ValueInput
                      kind={f.kind}
                      value={storedValue(o, f)}
                      onCommit={(v) => set(o, { values: { ...o.values, [f.id]: v } })}
                      testId={`objects-table-${row}-${f.name}`}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** Ein Objekt: Name, Kurzname, Beschreibung, Hauptbild, Werte, Bilder-Ordner */
function ObjectEditor({
  type,
  object,
  onRemoved,
}: {
  type: ObjectType
  object: GameObject
  onRemoved: () => void
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data, dir, execute } = useProject()
  const lang = useEditorUi((s) => s.contentLanguage)
  const [problem, setProblem] = useState<string | null>(null)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  const preview = (id: Id): string =>
    dir ? (window.pathwerk?.media.previewUrl(dir, id) ?? '') : ''
  const set = (change: Partial<GameObject>): void => {
    const cmd = updateObject(useProject.getState().data!, object.id, change)
    if (cmd) execute(cmd)
  }
  const setFolder = (folder: ImageFolder, change: Partial<ImageFolder>): void =>
    set({ folders: object.folders.map((f) => (f.id === folder.id ? { ...f, ...change } : f)) })
  const index = objectsOfType(data, type.id).findIndex((o) => o.id === object.id)
  const count = objectsOfType(data, type.id).length

  return (
    <div className="event-editor form compact" data-testid="object-editor">
      <div className="event-head">
        <TextField
          label={t('objects.name')}
          help={t('help.objectName')}
          value={object.name[main] ?? ''}
          onCommit={(name) => set({ name: { ...object.name, [main]: name } })}
          testId="object-name"
        />
        <label className="field">
          <FieldLabel text={t('objects.key')} help={t('help.objectKey')} />
          <input
            key={object.key}
            defaultValue={object.key}
            onBlur={(e) => {
              const key = e.currentTarget.value.trim()
              if (key === object.key) return
              const p = objectKeyProblem(data, key, object.id)
              if (p) {
                setProblem(t(`objects.keyProblem_${p}`, { name: key }))
                e.currentTarget.value = object.key
                return
              }
              setProblem(null)
              set({ key })
            }}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            data-testid="object-key"
          />
        </label>
        <button
          type="button"
          className="icon-button small"
          disabled={index <= 0}
          title={t('objects.up')}
          onClick={() => {
            const cmd = moveObject(data, object.id, -1)
            if (cmd) execute(cmd)
          }}
        >
          ↑
        </button>
        <button
          type="button"
          className="icon-button small"
          disabled={index >= count - 1}
          title={t('objects.down')}
          onClick={() => {
            const cmd = moveObject(data, object.id, 1)
            if (cmd) execute(cmd)
          }}
        >
          ↓
        </button>
        <button
          type="button"
          className="btn danger-outline small"
          onClick={() => {
            const cmd = removeObject(data, object.id)
            if (cmd) {
              execute(cmd)
              onRemoved()
            }
          }}
          data-testid="remove-object"
        >
          🗑 {t('objects.removeObject')}
        </button>
      </div>
      {problem && <p className="message warning small">{problem}</p>}
      <p className="muted small-text">
        {t('objects.keyHint', { key: object.key, field: type.fields[0]?.name ?? 'preis' })}
      </p>
      <div className="object-columns">
        <div>
          <TextField
            label={t('objects.description')}
            help={t('help.objectDescription')}
            value={object.description[main] ?? ''}
            multiline
            onCommit={(d) => set({ description: { ...object.description, [main]: d } })}
            testId="object-description"
          />
          {type.fields.length > 0 && (
            <div className="field">
              <FieldLabel text={t('objects.values')} help={t('help.objectValues')} />
              <table className="fields-table">
                <tbody>
                  {type.fields.map((f, i) => (
                    <tr key={f.id}>
                      <td>
                        <code>{f.name}</code>
                        {f.mode === 'state' && (
                          <small className="muted"> · {t('objects.mode_state')}</small>
                        )}
                      </td>
                      <td>
                        <ValueInput
                          kind={f.kind}
                          value={storedValue(object, f)}
                          onCommit={(v) => set({ values: { ...object.values, [f.id]: v } })}
                          testId={`object-value-${i}`}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div>
          <div className="field">
            <FieldLabel text={t('objects.image')} help={t('help.objectImage')} />
            <AssetPicker
              value={object.image}
              kinds={['image']}
              emptyLabel={t('objects.noImage')}
              onChange={(id) => set({ image: id })}
              testId="object-image"
            />
          </div>
          {object.image && <img className="object-image" src={preview(object.image)} alt="" />}
          <FieldLabel text={t('objects.folders')} help={t('help.objectFolders')} />
          {object.folders.map((folder) => (
            <div key={folder.id} className="object-folder" data-testid="object-folder">
              <div className="object-folder-head">
                <input
                  key={folder.name}
                  defaultValue={folder.name}
                  onBlur={(e) =>
                    e.currentTarget.value.trim() &&
                    e.currentTarget.value !== folder.name &&
                    setFolder(folder, { name: e.currentTarget.value.trim() })
                  }
                  onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                />
                <button
                  type="button"
                  className="icon-button small"
                  title={t('objects.removeFolder')}
                  onClick={() => set({ folders: object.folders.filter((f) => f.id !== folder.id) })}
                >
                  ✕
                </button>
              </div>
              <div className="object-thumbs">
                {folder.assetIds.map((id) => (
                  <span key={id} className="object-thumb">
                    <img src={preview(id)} alt="" />
                    <button
                      type="button"
                      className="icon-button small"
                      title={t('objects.removeImage')}
                      onClick={() =>
                        setFolder(folder, { assetIds: folder.assetIds.filter((x) => x !== id) })
                      }
                    >
                      ✕
                    </button>
                  </span>
                ))}
              </div>
              <AssetPicker
                kinds={['image']}
                addLabel={t('objects.addImage')}
                exclude={folder.assetIds}
                onAdd={(ids) => setFolder(folder, { assetIds: [...folder.assetIds, ...ids] })}
                testId="folder-add-image"
              />
            </div>
          ))}
          <button
            type="button"
            className="btn small"
            onClick={() =>
              set({
                folders: [
                  ...object.folders,
                  createImageFolder(`${t('objects.newFolder')} ${object.folders.length + 1}`),
                ],
              })
            }
            data-testid="add-folder"
          >
            + {t('objects.addFolder')}
          </button>
        </div>
      </div>
    </div>
  )
}
