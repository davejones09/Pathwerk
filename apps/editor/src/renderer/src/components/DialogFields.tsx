import {
  BUILTIN_FONTS,
  createDialogAnswer,
  createDialogLine,
  createDialogBoxLine,
  dialogBoxLines,
  type DialogBoxLine,
  fontStack,
  type DialogAnswer,
  type DialogBoxProps,
  type DialogLine,
  type DialogNodeProps,
  type ElementChange,
  type Id,
  type TutorialHintProps,
  type HintArrow,
  type AchievementListProps,
} from '@pathwerk/core'
import { useTranslation } from 'react-i18next'
import { registerNodeInspector } from '../flow/NodeProperties'
import { LANGUAGE_NAMES } from '../i18n'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'
import { ColorField, NumberField, Row, TextField, Toggles } from './Fields'
import { FormulaField, TemplateProblem } from './FormulaField'
import { FieldLabel } from './Help'

type Update = (change: ElementChange, labelKey?: string) => void

/** Figur auswählen (oder Erzähler) */
function CharacterSelect({
  value,
  onChange,
  testId,
}: {
  value: Id | null
  onChange: (id: Id | null) => void
  testId?: string
}) {
  const { t } = useTranslation()
  const data = useProject((s) => s.data)
  const lang = useEditorUi((s) => s.contentLanguage)
  if (!data) return null
  const main = lang ?? data.project.mainLanguage
  return (
    <select
      value={value ?? ''}
      onChange={(e) => onChange((e.target.value || null) as Id | null)}
      data-testid={testId}
    >
      <option value="">{t('dialog.narrator')}</option>
      {data.characters.map((c) => (
        <option key={c.id} value={c.id}>
          {c.name[main] || c.key}
        </option>
      ))}
    </select>
  )
}

/** Stimmung (Portrait) einer Figur */
function MoodSelect({
  characterId,
  value,
  onChange,
}: {
  characterId: Id | null
  value: string
  onChange: (mood: string) => void
}) {
  const { t } = useTranslation()
  const c = useProject((s) => s.data?.characters.find((x) => x.id === characterId))
  if (!c || c.portraits.length <= 1) return null
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} title={t('dialog.mood')}>
      <option value="">{t('dialog.moodDefault')}</option>
      {c.portraits
        .filter((p) => p.mood)
        .map((p) => (
          <option key={p.id} value={p.mood}>
            {p.mood}
          </option>
        ))}
    </select>
  )
}

/** Prüfstein: weitere Zeilen in derselben Dialogbox – jeder Klick im Spiel zeigt die nächste */
function MoreLines({
  p,
  languages,
  set,
}: {
  p: DialogBoxProps
  languages: (keyof DialogBoxLine['text'])[]
  set: (change: Partial<DialogBoxProps>, labelKey?: string) => void
}) {
  const { t } = useTranslation()
  const lines = dialogBoxLines(p)
  const change = (i: number, line: DialogBoxLine | null): void => {
    const next = [...lines]
    if (line) next[i] = line
    else next.splice(i, 1)
    set({ more: next }, 'commands.editText')
  }
  return (
    <div className="field">
      <FieldLabel text={t('dialog.moreLines')} help={t('help.dialogMoreLines')} />
      {lines.map((line, i) => (
        <div key={line.id} className="dialog-more-line" data-testid={`dialog-more-${i}`}>
          <div className="row">
            <span className="muted">{i + 2}.</span>
            <CharacterSelect
              value={line.characterId}
              onChange={(characterId) => change(i, { ...line, characterId })}
              testId={`dialog-more-character-${i}`}
            />
            <button
              type="button"
              className="btn small"
              title={t('dialog.removeLine')}
              onClick={() => change(i, null)}
            >
              ✕
            </button>
          </div>
          {languages.map((lang) => (
            <TextField
              key={lang}
              multiline
              label={languages.length > 1 ? LANGUAGE_NAMES[lang] : ''}
              value={line.text[lang] ?? ''}
              onCommit={(v) => change(i, { ...line, text: { ...line.text, [lang]: v } })}
              testId={`dialog-more-text-${i}-${lang}`}
            />
          ))}
          {languages.map((lang) => (
            <TemplateProblem key={lang} text={line.text[lang] ?? ''} />
          ))}
        </div>
      ))}
      <button
        type="button"
        className="btn small"
        onClick={() =>
          set(
            { more: [...lines, createDialogBoxLine(lines.at(-1)?.characterId ?? p.characterId)] },
            'commands.editText',
          )
        }
        data-testid="dialog-add-line"
      >
        {t('dialog.moreAdd')}
      </button>
    </div>
  )
}

/** Etappe 6e: Dialogbox auf der Seite */
export function DialogBoxFields({ props: p, update }: { props: DialogBoxProps; update: Update }) {
  const { t } = useTranslation()
  const project = useProject((s) => s.project)
  const set = (change: Partial<DialogBoxProps>, labelKey = 'commands.formatDialog'): void =>
    update({ props: change }, labelKey)
  const languages = project
    ? [project.mainLanguage, ...project.languages.filter((l) => l !== project.mainLanguage)]
    : []
  return (
    <>
      <label className="field">
        <FieldLabel text={t('dialog.character')} help={t('help.dialogCharacter')} />
        <CharacterSelect
          value={p.characterId}
          onChange={(characterId) => set({ characterId, mood: '' })}
          testId="dialog-box-character"
        />
      </label>
      <MoodSelect characterId={p.characterId} value={p.mood} onChange={(mood) => set({ mood })} />
      {languages.map((lang) => (
        <TextField
          key={lang}
          multiline
          label={
            languages.length > 1
              ? `${t('dialog.text')} · ${LANGUAGE_NAMES[lang]}`
              : t('dialog.text')
          }
          help={t('help.dialogText')}
          value={p.text[lang] ?? ''}
          onCommit={(v) => set({ text: { ...p.text, [lang]: v } }, 'commands.editText')}
          testId={`dialog-box-text-${lang}`}
        />
      ))}
      {languages.map((lang) => (
        <TemplateProblem key={lang} text={p.text[lang] ?? ''} />
      ))}
      <MoreLines p={p} languages={languages} set={set} />
      <NumberField
        label={t('dialog.hideStep')}
        help={t('help.dialogHideStep')}
        value={p.hideStep ?? 0}
        min={0}
        max={99}
        onCommit={(n) => set({ hideStep: n >= 1 ? Math.round(n) : null })}
        testId="dialog-box-hide-step"
      />
      <Toggles<'left' | 'right'>
        label={t('dialog.portraitSide')}
        options={[
          { value: 'left', label: t('dialog.left') },
          { value: 'right', label: t('dialog.right') },
        ]}
        value={p.portraitSide}
        onChange={(portraitSide) => set({ portraitSide })}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={p.showPortrait}
          onChange={() => set({ showPortrait: !p.showPortrait })}
        />
        {t('dialog.showPortrait')}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={p.showName}
          onChange={() => set({ showName: !p.showName })}
        />
        {t('dialog.showName')}
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={p.typewriter}
          onChange={() => set({ typewriter: !p.typewriter })}
        />
        {t('dialog.typewriter')}
      </label>
      <ColorField
        label={t('dialog.backColor')}
        value={p.backColor}
        alpha
        onCommit={(backColor) => set({ backColor })}
      />
      <ColorField
        label={t('inspector.color')}
        value={p.textColor}
        onCommit={(textColor) => set({ textColor })}
      />
      <Row>
        <NumberField
          label={t('inspector.fontSize')}
          value={p.fontSize}
          min={8}
          suffix="px"
          onCommit={(fontSize) => set({ fontSize })}
        />
        <NumberField
          label={t('inspector.radius')}
          value={p.borderRadius}
          min={0}
          suffix="px"
          onCommit={(borderRadius) => set({ borderRadius })}
        />
      </Row>
      <label className="field">
        <FieldLabel text={t('inspector.font')} help={t('help.font')} />
        <select
          value={p.fontFamily}
          onChange={(e) => set({ fontFamily: e.target.value })}
          style={{ fontFamily: fontStack(p.fontFamily) }}
        >
          {BUILTIN_FONTS.map((f) => (
            <option key={f.family} value={f.family} style={{ fontFamily: fontStack(f.family) }}>
              {f.family}
            </option>
          ))}
        </select>
      </label>
    </>
  )
}

/** Etappe 6e: Kasten „Dialog“ – Zeilen nacheinander, danach Antworten (je ein Ausgang) */
registerNodeInspector('dialog', function DialogInspector({ node, change }) {
  const { t } = useTranslation()
  const project = useProject((s) => s.project)
  const lang = useEditorUi((s) => s.contentLanguage) ?? project?.mainLanguage ?? 'de'
  const p = node.props as unknown as DialogNodeProps
  const setLines = (lines: DialogLine[]): void => change({ ...p, lines })
  const setAnswers = (answers: DialogAnswer[]): void => change({ ...p, answers })
  const line = (i: number, c: Partial<DialogLine>): void =>
    setLines(p.lines.map((l, j) => (j === i ? { ...l, ...c } : l)))
  const answer = (i: number, c: Partial<DialogAnswer>): void =>
    setAnswers(p.answers.map((a, j) => (j === i ? { ...a, ...c } : a)))
  const move = <T,>(list: T[], i: number, by: number): T[] => {
    const next = [...list]
    const [x] = next.splice(i, 1)
    next.splice(i + by, 0, x!)
    return next
  }
  return (
    <div className="node-cases">
      <FieldLabel text={t('dialog.lines')} help={t('help.dialogLines')} />
      {p.lines.map((l, i) => (
        <div key={l.id} className="dialog-line-card" data-testid="dialog-line">
          <div className="node-case-head">
            <strong>{i + 1}.</strong>
            <CharacterSelect
              value={l.characterId}
              onChange={(characterId) => line(i, { characterId, mood: '' })}
              testId={`dialog-line-character-${i}`}
            />
            <MoodSelect
              characterId={l.characterId}
              value={l.mood}
              onChange={(mood) => line(i, { mood })}
            />
            <span className="spacer" />
            <button
              type="button"
              className="icon-button small"
              disabled={i === 0}
              onClick={() => setLines(move(p.lines, i, -1))}
            >
              ↑
            </button>
            <button
              type="button"
              className="icon-button small"
              disabled={i === p.lines.length - 1}
              onClick={() => setLines(move(p.lines, i, 1))}
            >
              ↓
            </button>
            <button
              type="button"
              className="icon-button small"
              title={t('dialog.removeLine')}
              onClick={() => setLines(p.lines.filter((_, j) => j !== i))}
            >
              ✕
            </button>
          </div>
          <TextField
            multiline
            label={t('dialog.text')}
            value={l.text[lang] ?? ''}
            placeholder={t('dialog.textPlaceholder')}
            onCommit={(v) => line(i, { text: { ...l.text, [lang]: v } })}
            testId={`dialog-line-text-${i}`}
          />
        </div>
      ))}
      <button
        type="button"
        className="btn small"
        onClick={() =>
          setLines([...p.lines, createDialogLine(p.lines.at(-1)?.characterId ?? null)])
        }
        data-testid="dialog-add-line"
      >
        + {t('dialog.addLine')}
      </button>

      <FieldLabel text={t('dialog.answers')} help={t('help.dialogAnswers')} />
      {p.answers.length === 0 && <small className="muted">{t('dialog.noAnswers')}</small>}
      {p.answers.map((a, i) => (
        <div key={a.id} className="dialog-line-card" data-testid="dialog-answer">
          <div className="node-case-head">
            <strong>{String.fromCharCode(65 + (i % 26))}</strong>
            <span className="spacer" />
            <button
              type="button"
              className="icon-button small"
              title={t('dialog.removeAnswer')}
              onClick={() => setAnswers(p.answers.filter((_, j) => j !== i))}
            >
              ✕
            </button>
          </div>
          <TextField
            label={t('dialog.answerText')}
            value={a.text[lang] ?? ''}
            placeholder={t('dialog.answerPlaceholder')}
            onCommit={(v) => answer(i, { text: { ...a.text, [lang]: v } })}
            testId={`dialog-answer-text-${i}`}
          />
          <FormulaField
            label={t('dialog.answerCondition')}
            help={t('help.dialogAnswerCondition')}
            value={a.condition}
            kind="expression"
            placeholder={t('dialog.answerConditionPlaceholder')}
            onCommit={(condition) => answer(i, { condition })}
          />
        </div>
      ))}
      <button
        type="button"
        className="btn small"
        onClick={() => setAnswers([...p.answers, createDialogAnswer()])}
        data-testid="dialog-add-answer"
      >
        + {t('dialog.addAnswer')}
      </button>
    </div>
  )
})

/** Etappe 6f: Tutorial-Hinweis */
export function TutorialHintFields({
  props: p,
  update,
}: {
  props: TutorialHintProps
  update: Update
}) {
  const { t } = useTranslation()
  const project = useProject((s) => s.project)
  const set = (change: Partial<TutorialHintProps>, labelKey = 'commands.formatHint'): void =>
    update({ props: change }, labelKey)
  const languages = project
    ? [project.mainLanguage, ...project.languages.filter((l) => l !== project.mainLanguage)]
    : []
  return (
    <>
      <p className="muted small-text">{t('hint.about')}</p>
      {languages.map((lang) => (
        <TextField
          key={lang}
          multiline
          label={
            languages.length > 1
              ? `${t('dialog.text')} · ${LANGUAGE_NAMES[lang]}`
              : t('dialog.text')
          }
          help={t('help.hintText')}
          value={p.text[lang] ?? ''}
          onCommit={(v) => set({ text: { ...p.text, [lang]: v } }, 'commands.editText')}
          testId={`hint-text-${lang}`}
        />
      ))}
      <label className="field">
        <FieldLabel text={t('hint.arrow')} help={t('help.hintArrow')} />
        <select value={p.arrow} onChange={(e) => set({ arrow: e.target.value as HintArrow })}>
          {(['none', 'up', 'down', 'left', 'right'] as const).map((a) => (
            <option key={a} value={a}>
              {t(`hint.arrow_${a}`)}
            </option>
          ))}
        </select>
      </label>
      <ColorField
        label={t('dialog.backColor')}
        value={p.backColor}
        onCommit={(backColor) => set({ backColor })}
      />
      <ColorField
        label={t('inspector.color')}
        value={p.textColor}
        onCommit={(textColor) => set({ textColor })}
      />
      <Row>
        <NumberField
          label={t('inspector.fontSize')}
          value={p.fontSize}
          min={8}
          suffix="px"
          onCommit={(fontSize) => set({ fontSize })}
        />
      </Row>
    </>
  )
}

/** Etappe 6f: Erfolgsliste */
export function AchievementListFields({
  props: p,
  update,
}: {
  props: AchievementListProps
  update: Update
}) {
  const { t } = useTranslation()
  const set = (change: Partial<AchievementListProps>): void =>
    update({ props: change }, 'commands.formatAchievementList')
  return (
    <>
      <p className="muted small-text">{t('achievements.listAbout')}</p>
      <label className="check">
        <input
          type="checkbox"
          checked={p.showLocked}
          onChange={() => set({ showLocked: !p.showLocked })}
        />
        {t('achievements.showLocked')}
      </label>
      <ColorField
        label={t('dialog.backColor')}
        value={p.backColor}
        alpha
        onCommit={(backColor) => set({ backColor })}
      />
      <ColorField
        label={t('inspector.color')}
        value={p.textColor}
        onCommit={(textColor) => set({ textColor })}
      />
      <ColorField
        label={t('achievements.accent')}
        value={p.accentColor}
        onCommit={(accentColor) => set({ accentColor })}
      />
      <Row>
        <NumberField
          label={t('inspector.fontSize')}
          value={p.fontSize}
          min={8}
          suffix="px"
          onCommit={(fontSize) => set({ fontSize })}
        />
      </Row>
    </>
  )
}
