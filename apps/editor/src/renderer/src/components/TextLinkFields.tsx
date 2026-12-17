import {
  createTextLink,
  parseTextLinks,
  targetFromId,
  type Language,
  type TextLink,
  type TextProps,
} from '@pathwerk/core'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ActionsEditor } from './ActionsEditor'
import { ColorField, TextField } from './Fields'
import { FormulaField } from './FormulaField'
import { FieldLabel, Help } from './Help'
import { TargetSelect } from './TargetSelect'

type Set = (props: Partial<TextProps>, labelKey?: string) => void

/** Textstück im Text als Button markieren: `Studio` → `[[Studio|id]]` (erstes freies Vorkommen) */
export function markAsLink(
  text: string,
  phrase: string,
  id: string,
): { text: string; found: boolean } {
  const wanted = phrase.trim()
  if (!wanted) return { text, found: false }
  let offset = 0
  for (const part of parseTextLinks(text)) {
    if (part.kind === 'text') {
      const i = part.text.indexOf(wanted)
      if (i >= 0) {
        const at = offset + i
        return {
          text: `${text.slice(0, at)}[[${wanted}|${id}]]${text.slice(at + wanted.length)}`,
          found: true,
        }
      }
      offset += part.text.length
    } else {
      offset += `[[${part.label}|${part.id}]]`.length
    }
  }
  return { text, found: false }
}

/** Markierung eines Text-Buttons entfernen – die Beschriftung bleibt als normaler Text */
function unlink(text: string, id: string): string {
  return text.replace(new RegExp(`\\[\\[([^\\]|]+)\\|${id}\\]\\]`, 'g'), '$1')
}

/** Davids Wunsch: Text-Buttons – Textstücke, die wie ein Button funktionieren */
export function TextLinkFields({
  props: p,
  set,
  language,
}: {
  props: TextProps
  set: Set
  language: Language
}): React.JSX.Element {
  const { t } = useTranslation()
  const [phrase, setPhrase] = useState('')
  const [problem, setProblem] = useState(false)
  const text = p.text[language] ?? ''
  const labels = new Map<string, string>()
  for (const [, value] of Object.entries(p.text))
    for (const part of parseTextLinks(value ?? ''))
      if (part.kind === 'link' && !labels.has(part.id)) labels.set(part.id, part.label)

  function add(): void {
    const link = createTextLink()
    const result = markAsLink(text, phrase, link.id)
    if (!result.found) {
      setProblem(true)
      return
    }
    setProblem(false)
    setPhrase('')
    set(
      { text: { ...p.text, [language]: result.text }, links: [...p.links, link] },
      'commands.addTextLink',
    )
  }

  const change = (id: string, c: Partial<TextLink>, labelKey = 'commands.editTextLink'): void =>
    set({ links: p.links.map((l) => (l.id === id ? { ...l, ...c } : l)) }, labelKey)

  return (
    <div className="inspector-section" data-testid="text-links">
      <FieldLabel text={t('textLinks.title')} help={t('help.textLinks')} />
      <div className="row-inline">
        <input
          type="text"
          value={phrase}
          placeholder={t('textLinks.phrasePlaceholder')}
          onChange={(e) => setPhrase(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          data-testid="text-link-phrase"
        />
        <button type="button" className="btn small" onClick={add} data-testid="text-link-add">
          {t('textLinks.add')}
        </button>
      </div>
      {problem && <small className="message warning small">{t('textLinks.notFound')}</small>}
      {p.links.map((link) => (
        <div key={link.id} className="more-condition" data-testid="text-link">
          <div className="more-condition-head">
            <span>🔗 {labels.get(link.id) ?? t('textLinks.missing')}</span>
            <button
              type="button"
              className="icon-button"
              title={t('textLinks.remove')}
              data-testid="text-link-remove"
              onClick={() => {
                const next: Record<string, string> = {}
                for (const [lang, value] of Object.entries(p.text))
                  next[lang] = unlink(value ?? '', link.id)
                set(
                  { text: next, links: p.links.filter((l) => l.id !== link.id) },
                  'commands.removeTextLink',
                )
              }}
            >
              ✕
            </button>
          </div>
          <label className="field">
            <FieldLabel text={t('inspector.target')} help={t('help.buttonTarget')} />
            <TargetSelect
              value={link.target}
              onChange={(id) => change(link.id, { target: targetFromId(id) as TextLink['target'] })}
              highlightEmpty={link.actions.length === 0}
              emptyLabel={
                link.actions.length > 0 ? t('inspector.stayOnPage') : t('inspector.noTarget')
              }
              testId="text-link-target"
            />
          </label>
          <FormulaField
            label={t('inspector.enabledIf')}
            help={t('help.enabledIf')}
            value={link.enabledIf}
            kind="expression"
            placeholder={t('inspector.enabledIfPlaceholder')}
            onCommit={(enabledIf) => change(link.id, { enabledIf })}
            testId="text-link-enabled-if"
          />
          {link.enabledIf.trim() !== '' && (
            <TextField
              label={t('inspector.disabledHint')}
              help={t('help.disabledHint')}
              value={link.disabledHint[language] ?? ''}
              placeholder={t('inspector.disabledHintPlaceholder')}
              onCommit={(v) =>
                change(link.id, { disabledHint: { ...link.disabledHint, [language]: v } })
              }
            />
          )}
          <ActionsEditor
            label={t('inspector.actions')}
            help={t('help.buttonActions')}
            actions={link.actions}
            onChange={(actions, labelKey) => change(link.id, { actions }, labelKey)}
          />
          <ColorField
            label={t('textLinks.color')}
            value={link.color}
            onCommit={(color) => change(link.id, { color })}
          />
          <ColorField
            label={t('textLinks.hoverColor')}
            value={link.hoverColor}
            onCommit={(hoverColor) => change(link.id, { hoverColor })}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={link.underline}
              onChange={() => change(link.id, { underline: !link.underline })}
            />
            {t('textLinks.underline')}
            <Help text={t('help.textLinkUnderline')} />
          </label>
        </div>
      ))}
    </div>
  )
}
