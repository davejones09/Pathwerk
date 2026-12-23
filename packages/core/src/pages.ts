import { defaultAnimation, isAnimation } from './motion'
import { defaultPageMusic, isPageMusic, type PageMusic } from './music'
import { FORMAT_VERSIONS, type VersionedFile } from './format'
import { createId, isId, type Id } from './ids'
import {
  ANCHOR_MODES,
  DEFAULT_ANCHOR,
  getElementType,
  type AnchorMode,
  type ElementContext,
  type Frame,
  type PageElement,
} from './elements'
import { ARTBOARD, type Orientation } from './project'

/** Eine Seite des Spiels – gespeichert als `seiten/<id>.json`. */

export const PAGES_FOLDER = 'seiten'

export type BackgroundFit = 'cover' | 'contain'

export interface PageBackground {
  color: string
  assetId: Id | null
  fit: BackgroundFit
}

export interface Page extends VersionedFile {
  id: Id
  name: string
  /** Ordner in der Seitenliste, z. B. „Stadt“ – leer = kein Ordner */
  folder: string
  background: PageBackground
  /** Reihenfolge = Stapel: das erste Element liegt ganz hinten */
  elements: PageElement[]
  /**
   * Zweite Anordnung für das andere Format (Hoch/Quer). Datenmodell schon da,
   * Bearbeitung kommt in Etappe 7. Pro Element nur Position/Größe.
   */
  alternateLayout: { orientation: Orientation; frames: Record<string, Frame> } | null
  /**
   * Länge der Seite in Pixeln, wenn sie länger als ein Bildschirm ist (im Spiel wird gescrollt).
   * `null` = genau ein Bildschirm (1080 quer bzw. 1920 hoch).
   */
  height: number | null
  /** Benutzte Layout-Vorlage (Etappe 4½) – `null` = keine */
  templateId: Id | null
  /** Hintergrund kommt aus der Vorlage (bis er auf der Seite selbst geändert wird) */
  backgroundLinked: boolean
  /** Was passiert mit der Musik beim Betreten der Seite (Etappe 5b) */
  music: PageMusic
  /** „Gilt für“: Objekt der ganzen Seite – `null` = das zuletzt angeklickte (aktuelles Objekt) */
  context?: Id | null
  /**
   * Prüfstein: Logik-Kasten, der beim Betreten der Seite startet (z. B. ein Dialog-Kasten) –
   * `null` = keiner. Ältere Seiten bekommen das per Migration 22 → 23.
   */
  onEnter?: { kind: 'node'; nodeId: Id; input?: string } | null
  /** Prüfstein: beim erneuten Betreten Klick-Schritte bis Nr. … überspringen (0 = nicht) */
  revisitStep?: number
}

/** Größte erlaubte Seitenlänge (10 Bildschirme quer). */
export const MAX_PAGE_HEIGHT = 10800

/** Größe der Arbeitsfläche dieser Seite – bei langen Seiten höher als ein Bildschirm. */
export function pageSize(
  page: Pick<Page, 'height'> | null | undefined,
  orientation: Orientation,
): { width: number; height: number } {
  const board = ARTBOARD[orientation]
  const height = page?.height ? Math.max(board.height, page.height) : board.height
  return { width: board.width, height }
}

export function createPage(name: string, folder = ''): Page {
  return {
    formatVersion: FORMAT_VERSIONS.page,
    id: createId('page'),
    name: name.trim(),
    folder: folder.trim(),
    background: { color: '#202227', assetId: null, fit: 'cover' },
    elements: [],
    alternateLayout: null,
    height: null,
    templateId: null,
    backgroundLinked: false,
    music: defaultPageMusic(),
    context: null,
    onEnter: null,
    revisitStep: 0,
  }
}

/** Neues Element einer Art, mittig auf der Arbeitsfläche (oder an einer Wunschstelle). */
export function createElement(
  type: string,
  context: ElementContext,
  options: {
    name: string
    center?: { x: number; y: number }
    size?: { width: number; height: number }
  },
): PageElement {
  const definition = getElementType(type)
  if (!definition) throw new Error(`Unbekannte Element-Art: ${type}`)
  const board = ARTBOARD[context.orientation]
  const size = options.size ?? definition.defaultSize(context)
  const center = options.center ?? { x: board.width / 2, y: board.height / 2 }
  return {
    id: createId('element'),
    type,
    name: options.name,
    frame: {
      x: Math.round(center.x - size.width / 2),
      y: Math.round(center.y - size.height / 2),
      width: Math.round(size.width),
      height: Math.round(size.height),
      rotation: 0,
    },
    opacity: 1,
    hidden: false,
    locked: false,
    anchor: { ...DEFAULT_ANCHOR },
    groupId: null,
    visibleIf: '',
    chance: '',
    fromTemplate: null,
    animation: defaultAnimation(),
    context: null,
    props: definition.createProps(context) as Record<string, unknown>,
  }
}

/** Ein frischer Name, der in der Liste noch nicht vorkommt: „Seite 3“, „Text 2“ … */
export function uniqueName(base: string, existing: readonly string[]): string {
  const taken = new Set(existing)
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) if (!taken.has(`${base} ${n}`)) return `${base} ${n}`
}

const isNum = (v: unknown): boolean => typeof v === 'number' && Number.isFinite(v)

export function validatePage(data: unknown): string[] {
  const errors = validateBoard(data, 'page', FORMAT_VERSIONS.page)
  if (errors[0] === 'not-an-object') return errors
  const p = data as Record<string, unknown>
  if (p['templateId'] !== null && !isId(p['templateId'], 'template')) errors.push('templateId')
  if (typeof p['backgroundLinked'] !== 'boolean') errors.push('backgroundLinked')
  if (!isPageMusic(p['music'])) errors.push('music')
  if (!isContext(p['context'])) errors.push('context')
  return errors
}

/** „Gilt für“: fehlt, `null` oder ein Objekt */
export const isContext = (v: unknown): boolean => v === undefined || v === null || isId(v, 'object')

/** Gemeinsame Prüfung für Seiten und Layout-Vorlagen (beide haben Hintergrund und Elemente). */
export function validateBoard(data: unknown, kind: 'page' | 'template', version: number): string[] {
  if (typeof data !== 'object' || data === null) return ['not-an-object']
  const p = data as Record<string, unknown>
  const errors: string[] = []
  if (p['formatVersion'] !== version) errors.push('formatVersion')
  if (!isId(p['id'], kind)) errors.push('id')
  if (typeof p['name'] !== 'string') errors.push('name')
  if (typeof p['folder'] !== 'string') errors.push('folder')
  const bg = p['background'] as Partial<PageBackground> | undefined
  if (!bg || typeof bg.color !== 'string' || (bg.assetId !== null && !isId(bg.assetId, 'asset'))) {
    errors.push('background')
  }
  if (
    p['height'] !== null &&
    !(typeof p['height'] === 'number' && p['height'] > 0 && p['height'] <= MAX_PAGE_HEIGHT)
  )
    errors.push('height')
  const onEnter = p['onEnter'] as { kind?: unknown; nodeId?: unknown } | null | undefined
  if (
    onEnter !== undefined &&
    onEnter !== null &&
    !(onEnter.kind === 'node' && isId(onEnter.nodeId, 'node'))
  )
    errors.push('onEnter')
  const revisit = p['revisitStep']
  if (
    revisit !== undefined &&
    !(Number.isInteger(revisit) && (revisit as number) >= 0 && (revisit as number) <= 99)
  )
    errors.push('revisitStep')
  if (!Array.isArray(p['elements'])) return [...errors, 'elements']
  const ids = new Set<string>()
  p['elements'].forEach((raw: unknown, i) => {
    const el = raw as Partial<PageElement> | null
    const f = el?.frame
    const definition = el ? getElementType(String(el.type)) : undefined
    if (
      !el ||
      !isId(el.id, 'element') ||
      ids.has(el.id) ||
      !definition ||
      !f ||
      ![f.x, f.y, f.width, f.height, f.rotation].every(isNum) ||
      !el.anchor ||
      !ANCHOR_MODES.includes(el.anchor.horizontal as AnchorMode) ||
      !ANCHOR_MODES.includes(el.anchor.vertical as AnchorMode) ||
      (el.groupId !== null && !isId(el.groupId, 'group')) ||
      typeof el.visibleIf !== 'string' ||
      typeof el.chance !== 'string' ||
      !isContext(el.context) ||
      !isAnimation(el.animation) ||
      !(
        el.fromTemplate === null ||
        (typeof el.fromTemplate === 'object' &&
          isId(el.fromTemplate.id, 'element') &&
          typeof el.fromTemplate.detached === 'boolean')
      ) ||
      definition.validateProps(el.props).length > 0
    ) {
      errors.push(`elements[${i}]`)
    } else {
      ids.add(el.id)
    }
  })
  return errors
}

/** Alle Medien, die eine Seite benutzt (Hintergrund + Elemente). */
export function pageAssetIds(page: Page): Id[] {
  const ids = new Set<Id>()
  if (page.background.assetId) ids.add(page.background.assetId)
  if (page.music?.mode === 'play') for (const id of page.music.tracks) ids.add(id)
  for (const el of page.elements) {
    for (const id of getElementType(el.type)?.assetIds(el.props) ?? []) ids.add(id)
  }
  return [...ids]
}

/** Auf welchen Seiten wird ein Medium benutzt? */
export function pagesUsingAsset(pages: readonly Page[], assetId: Id): Page[] {
  return pages.filter((p) => pageAssetIds(p).includes(assetId))
}
