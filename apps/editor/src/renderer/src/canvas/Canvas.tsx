import {
  ARTBOARD,
  pageSize,
  addElements,
  alignFrames,
  distributeFrames,
  expandToGroups,
  type AlignMode,
  createElement,
  deleteElements,
  createTextLink,
  type TextLink,
  reorderIds,
  setElementOrder,
  uniqueName,
  updateElements,
  createId,
  findBoard,
  withDefaultStyle,
  type Frame,
  type Id,
  type MediaAsset,
  type OrderMove,
  type PageElement,
  type TextProps,
  withMediaRadius,
  objectImages,
  cellOffset,
  initialValues,
  repeaterItems,
  repeaterOf,
  repeaterInsertIndex,
  chartData,
  gameEnvironment,
  type ChartProps,
  type RepeatedElement,
  type RepeaterProps,
} from '@pathwerk/core'
import {
  ElementView,
  PageBackgroundView,
  textBoxStyle,
  textStyle,
  type RenderContext,
} from '@pathwerk/player'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CHARACTER_DRAG_TYPE, ASSET_DRAG_TYPE } from '../lib/dnd'
import { useEditorUi } from '../store/editor-ui'
import { useProject } from '../store/project'
import { CanvasToolbar } from './CanvasToolbar'
import {
  HANDLES,
  boundsOf,
  fitSize,
  intersects,
  normalizeBox,
  resizeFrame,
  rotationFor,
  snapMove,
  snapTargets,
  snapValue,
  type Box,
  type Handle,
  type Point,
} from './geometry'

type Interaction =
  | { kind: 'move'; start: Point; frames: Map<Id, Frame>; box: Box; moved: boolean }
  | { kind: 'resize'; id: Id; handle: Handle; frame: Frame }
  | { kind: 'rotate'; id: Id; frame: Frame }
  | { kind: 'marquee'; start: Point; additive: boolean; base: Id[] }
  | { kind: 'pan'; start: Point; pan: Point }

interface Draft {
  frames: Map<Id, Frame>
  guides: { vertical: number[]; horizontal: number[] }
  marquee: Box | null
}

const NO_DRAFT: Draft = {
  frames: new Map(),
  guides: { vertical: [], horizontal: [] },
  marquee: null,
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return !!el?.closest('input, textarea, select, [contenteditable="true"]')
}

/** Kopie mit neuen IDs (zum Einfügen und Verdoppeln). */
function cloneElements(elements: PageElement[], offset: number): PageElement[] {
  return elements.map((e) => ({
    ...structuredClone(e),
    id: createId('element'),
    // Eingefügte Kopien sind normale Elemente (nicht mehr mit einer Vorlage verbunden)
    fromTemplate: null,
    frame: { ...e.frame, x: e.frame.x + offset, y: e.frame.y + offset },
  }))
}

export function Canvas(): React.JSX.Element {
  const { t } = useTranslation()
  const { dir, data, execute, amend } = useProject()
  const ui = useEditorUi()
  const viewport = useRef<HTMLDivElement>(null)
  const interaction = useRef<Interaction | null>(null)
  const spaceDown = useRef(false)
  const [draft, setDraft] = useState<Draft>(NO_DRAFT)
  const [panning, setPanning] = useState(false)
  const [spaceHeld, setSpaceHeld] = useState(false)

  const project = data?.project
  const page = (data ? findBoard(data, ui.currentPageId) : undefined) ?? null
  const orientation = project?.orientation ?? 'landscape'
  // Lange Seiten sind höher als ein Bildschirm
  const board = pageSize(page, orientation)
  const screenHeight = ARTBOARD[orientation].height
  const boardRef = useRef<HTMLDivElement>(null)
  const language = ui.contentLanguage ?? project?.mainLanguage ?? 'de'
  const { zoom, pan } = ui

  const assets = useMemo(
    () => new Map(data?.media.assets.map((a) => [a.id as string, a]) ?? []),
    [data?.media],
  )

  const context: RenderContext = useMemo(
    () => ({
      language,
      fallbackLanguage: project?.mainLanguage ?? 'de',
      orientation,
      mode: 'editor',
      resolveAsset: (id) =>
        dir && assets.has(id) ? (window.pathwerk?.media.previewUrl(dir, id) ?? null) : null,
      isVideo: (id) => assets.get(id)?.kind === 'video',
      placeholders: {
        text: t('canvas.textPlaceholder'),
        image: t('canvas.imagePlaceholder'),
        video: t('canvas.videoPlaceholder'),
        button: t('canvas.buttonPlaceholder'),
        randomMedia: t('canvas.randomMediaPlaceholder'),
        objectImage: t('canvas.objectImagePlaceholder'),
        repeater: t('elements.repeater'),
        achievements: t('achievements.listPlaceholder'),
        hintOk: t('achievements.hintOk'),
        input: t('controls.inputEditorPlaceholder'),
      },
      previewStates: ui.buttonPreview,
      objectId: page?.context ?? null,
      objectImages: (objectId, folder) => (data ? objectImages(data, objectId, folder) : []),
      // Etappe 6b: Balken und Diagramme mit den Startwerten zeigen
      ...(data
        ? {
            previewEnv: gameEnvironment(data, initialValues(data.variables.variables)),
            dialogData: () => data,
            chartData: (props: ChartProps) =>
              chartData(
                data,
                initialValues(data.variables.variables),
                props,
                language,
                project?.mainLanguage ?? language,
              ),
          }
        : {}),
    }),
    [
      language,
      project?.mainLanguage,
      orientation,
      dir,
      assets,
      t,
      ui.buttonPreview,
      page?.context,
      data,
    ],
  )

  // ---------------------------------------------------------------------------
  // Ansicht: Einpassen und Zoomen
  // ---------------------------------------------------------------------------

  const fit = useCallback(() => {
    const el = viewport.current
    if (!el) return
    const { width, height } = el.getBoundingClientRect()
    if (width === 0 || height === 0) return
    // Lange Seiten: so einpassen, dass ein Bildschirm-Abschnitt passt, oben beginnend
    const z = Math.min((width - 64) / board.width, (height - 64) / screenHeight)
    const tall = board.height > screenHeight
    ui.setView(z, {
      x: (width - board.width * z) / 2,
      y: tall ? 32 : (height - board.height * z) / 2,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board.width, board.height, screenHeight])

  useEffect(() => {
    fit()
  }, [fit, ui.fitRequest, page?.id])

  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const observer = new ResizeObserver(() => fit())
    observer.observe(el)
    return () => observer.disconnect()
  }, [fit])

  // Mausrad zoomt – der Punkt unter der Maus bleibt stehen
  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      // Umschalt + Mausrad: hoch/runter schieben (praktisch bei langen Seiten)
      if (e.shiftKey) {
        const { zoom: z, pan: p, setView } = useEditorUi.getState()
        const delta = e.deltaY || e.deltaX
        setView(z, { x: p.x, y: p.y - delta })
        return
      }
      const rect = el.getBoundingClientRect()
      const cursor = { x: e.clientX - rect.left, y: e.clientY - rect.top }
      const { zoom: z, pan: p, setView } = useEditorUi.getState()
      const next = Math.min(4, Math.max(0.05, z * Math.pow(1.0015, -e.deltaY)))
      setView(next, {
        x: cursor.x - ((cursor.x - p.x) * next) / z,
        y: cursor.y - ((cursor.y - p.y) * next) / z,
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const toBoard = useCallback(
    (clientX: number, clientY: number): Point => {
      const rect = viewport.current!.getBoundingClientRect()
      return { x: (clientX - rect.left - pan.x) / zoom, y: (clientY - rect.top - pan.y) / zoom }
    },
    [pan, zoom],
  )

  // ---------------------------------------------------------------------------
  // Befehle
  // ---------------------------------------------------------------------------

  // Mitwachsende Texte: tatsächliche Höhe messen und speichern (hängt sich an den letzten Schritt an)
  const measureAutoHeights = useCallback(() => {
    const root = boardRef.current
    const current = useProject.getState().data
    const pageNow = current ? findBoard(current, ui.currentPageId) : undefined
    if (!root || !current || !pageNow) return
    const changes: { id: Id; change: { frame: Partial<Frame> } }[] = []
    for (const el of pageNow.elements) {
      if (el.type !== 'text' || !(el.props as unknown as TextProps).autoHeight || el.hidden)
        continue
      const node = root.querySelector<HTMLElement>(`[data-element-id="${el.id}"]`)
      if (!node) continue
      const height = Math.max(1, Math.round(node.offsetHeight))
      if (Math.abs(height - el.frame.height) >= 1)
        changes.push({ id: el.id, change: { frame: { height } } })
    }
    if (changes.length > 0)
      amend(updateElements(current, pageNow.id, changes, 'commands.fitTextHeight'))
  }, [amend, ui.currentPageId])

  useLayoutEffect(() => {
    if (draft.frames.size === 0 && !ui.editingTextId) measureAutoHeights()
  })

  // Schriften laden nach → Höhen ändern sich noch einmal
  useEffect(() => {
    const root = boardRef.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      if (!useEditorUi.getState().editingTextId) measureAutoHeights()
    })
    root.querySelectorAll('[data-element-id]').forEach((n) => observer.observe(n))
    return () => observer.disconnect()
  }, [page, measureAutoHeights])

  const selected = useMemo(
    () => (page ? page.elements.filter((e) => ui.selectedIds.includes(e.id)) : []),
    [page, ui.selectedIds],
  )

  const commitFrames = useCallback(
    (frames: Map<Id, Frame>, labelKey: string) => {
      if (!data || !page || frames.size === 0) return
      execute(
        updateElements(
          data,
          page.id,
          [...frames].map(([id, frame]) => ({ id, change: { frame } })),
          labelKey,
        ),
      )
    },
    [data, page, execute],
  )

  const addNew = useCallback(
    (elements: PageElement[], labelKey?: string, avoidOverlap = false, index?: number) => {
      if (!data || !page) return
      // Neu erzeugte (nicht eingefügte) Medien bekommen die Standard-Eckrundung des Projekts
      if (!labelKey) elements = elements.map((el) => withMediaRadius(el, data.project))
      if (avoidOverlap) {
        // Liegt an der Stelle schon ein Element, rückt das neue um 40 px nach rechts unten (wie in PowerPoint)
        const taken = new Set(page.elements.map((e) => `${e.frame.x},${e.frame.y}`))
        elements = elements.map((el) => {
          const frame = { ...el.frame }
          while (taken.has(`${frame.x},${frame.y}`)) {
            frame.x += 40
            frame.y += 40
          }
          return { ...el, frame }
        })
      }
      execute(addElements(data, page.id, elements, labelKey, index))
      ui.select(elements.map((e) => e.id))
      useProject.getState().selectAsset(null)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, page, execute],
  )

  const addText = useCallback(() => {
    if (!page || !project) return
    const el = createElement(
      'text',
      { language, orientation },
      {
        name: uniqueName(
          t('elements.text'),
          page.elements.map((e) => e.name),
        ),
      },
    )
    const styled = data ? withDefaultStyle(data, el) : el
    addNew([styled], undefined, true)
    ui.setEditingText(el.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, data, project, language, orientation, addNew, t])

  // Wiederholer: Vorschau der weiteren Zellen und das Objekt der ersten Zelle
  const { ghosts, firstItem } = useMemo(() => {
    const none = { ghosts: [] as RepeatedElement[], firstItem: new Map<string, Id>() }
    if (!data || !page || !page.elements.some((e) => e.type === 'repeater')) return none
    const values = initialValues(data.variables.variables)
    const firstItem = new Map<string, Id>()
    const ghosts: RepeatedElement[] = []
    for (const r of page.elements.filter((e) => e.type === 'repeater')) {
      const items = repeaterItems(data, values, r.props as unknown as RepeaterProps)
      const members = page.elements.filter((el) => repeaterOf(page, el)?.id === r.id)
      for (const m of members) if (items[0]) firstItem.set(m.id, items[0].id)
      items.slice(1).forEach((obj, i) => {
        const off = cellOffset(r, i + 1)
        for (const m of members)
          ghosts.push({
            key: `${m.id}~${obj.id}`,
            element: {
              ...m,
              context: m.context ?? obj.id,
              frame: { ...m.frame, x: m.frame.x + off.x, y: m.frame.y + off.y },
            },
          })
      })
    }
    return { ghosts, firstItem }
  }, [data, page])

  const addRepeater = useCallback(() => {
    if (!page || !data) return
    const el = createElement(
      'repeater',
      { language, orientation },
      {
        name: uniqueName(
          t('elements.repeater'),
          page.elements.map((e) => e.name),
        ),
      },
    )
    addNew(
      [{ ...el, props: { ...el.props, typeId: data.objectTypes[0]?.id ?? null } }],
      undefined,
      true,
      repeaterInsertIndex(page),
    )
  }, [page, data, language, orientation, addNew, t])

  const addObjectImage = useCallback(() => {
    if (!page) return
    const el = createElement(
      'image',
      { language, orientation },
      {
        name: uniqueName(
          t('elements.image'),
          page.elements.map((e) => e.name),
        ),
      },
    )
    addNew([{ ...el, props: { ...el.props, fromObject: { folder: null } } }], undefined, true)
  }, [page, language, orientation, addNew, t])

  const addImage = useCallback(
    (asset: MediaAsset, center?: Point) => {
      if (!page) return
      const size = fitSize({ width: asset.width ?? 640, height: asset.height ?? 360 }, board)
      const el = createElement(
        'image',
        { language, orientation },
        {
          name: uniqueName(
            asset.name,
            page.elements.map((e) => e.name),
          ),
          size,
          ...(center ? { center } : {}),
        },
      )
      addNew([{ ...el, props: { ...el.props, assetId: asset.id } }], undefined, !center)
    },
    [page, board, language, orientation, addNew],
  )

  const addButton = useCallback(() => {
    if (!page) return
    const el = createElement(
      'button',
      { language, orientation },
      {
        name: uniqueName(
          t('elements.button'),
          page.elements.map((e) => e.name),
        ),
      },
    )
    const styled = data ? withDefaultStyle(data, el) : el
    addNew(
      [{ ...styled, props: { ...styled.props, label: { [language]: t('canvas.buttonDefault') } } }],
      undefined,
      true,
    )
  }, [page, data, language, orientation, addNew, t])

  /** Etappe 5d: Zufalls-Medium – Fotos/Videos wählt man danach rechts aus */
  const addRandom = useCallback(() => {
    if (!page) return
    const el = createElement(
      'randomMedia',
      { language, orientation },
      {
        name: uniqueName(
          t('elements.randomMedia'),
          page.elements.map((e) => e.name),
        ),
      },
    )
    addNew([el], undefined, true)
  }, [page, language, orientation, addNew, t])

  /** Etappe 5f: Schieberegler oder Schalter (Wert wählt man rechts) */
  const addControl = useCallback(
    (
      type:
        | 'slider'
        | 'toggle'
        | 'input'
        | 'bar'
        | 'chart'
        | 'levelImage'
        | 'achievementList'
        | 'tutorialHint',
    ) => {
      if (!page) return
      const el = createElement(
        type,
        { language, orientation },
        {
          name: uniqueName(
            t(`elements.${type}`),
            page.elements.map((e) => e.name),
          ),
        },
      )
      addNew([el], undefined, true)
    },
    [page, language, orientation, addNew, t],
  )

  /** Etappe 6e: Dialogbox – aus dem Reiter „Figuren“ gezogen oder über die Werkzeugleiste */
  const addDialogBox = useCallback(
    (characterId: Id | null, center?: Point) => {
      if (!page) return
      const el = createElement(
        'dialogBox',
        { language, orientation },
        {
          name: uniqueName(
            t('elements.dialogBox'),
            page.elements.map((e) => e.name),
          ),
          ...(center ? { center } : { center: { x: board.width / 2, y: board.height - 200 } }),
        },
      )
      addNew([{ ...el, props: { ...el.props, characterId } }], 'commands.addElement', !center)
    },
    [page, language, orientation, addNew, t, board],
  )

  const addVideo = useCallback(
    (asset: MediaAsset, center?: Point) => {
      if (!page) return
      const size = fitSize({ width: asset.width ?? 1920, height: asset.height ?? 1080 }, board, 0.5)
      const el = createElement(
        'video',
        { language, orientation },
        {
          name: uniqueName(
            asset.name,
            page.elements.map((e) => e.name),
          ),
          size,
          ...(center ? { center } : {}),
        },
      )
      addNew([{ ...el, props: { ...el.props, assetId: asset.id } }], undefined, !center)
    },
    [page, board, language, orientation, addNew],
  )

  const arrange = useCallback(
    (mode: AlignMode | 'distribute-h' | 'distribute-v') => {
      if (!data || !page) return
      const items = page.elements.filter((e) => ui.selectedIds.includes(e.id) && !e.locked)
      if (items.length === 0) return
      const frames =
        mode === 'distribute-h' || mode === 'distribute-v'
          ? distributeFrames(
              items.map((e) => e.frame),
              mode === 'distribute-h' ? 'horizontal' : 'vertical',
              board,
            )
          : alignFrames(
              items.map((e) => e.frame),
              mode,
              board,
            )
      commitFrames(
        new Map(items.map((e, i) => [e.id, frames[i]!])),
        mode.startsWith('distribute') ? 'commands.distributeElements' : 'commands.alignElements',
      )
    },
    [data, page, ui.selectedIds, board, commitFrames],
  )

  const group = useCallback(
    (on: boolean) => {
      if (!data || !page) return
      const ids = expandToGroups(page.elements, ui.selectedIds)
      if (on && ids.length < 2) return
      const groupId = on ? createId('group') : null
      execute(
        updateElements(
          data,
          page.id,
          ids.map((id) => ({ id, change: { groupId } })),
          on ? 'commands.group' : 'commands.ungroup',
        ),
      )
    },
    [data, page, ui.selectedIds, execute],
  )

  const reorder = useCallback(
    (move: OrderMove) => {
      if (!data || !page || ui.selectedIds.length === 0) return
      const order = page.elements.map((e) => e.id)
      execute(setElementOrder(data, page.id, reorderIds(order, ui.selectedIds, move)))
    },
    [data, page, ui.selectedIds, execute],
  )

  // ---------------------------------------------------------------------------
  // Tastatur: Pfeile, Entf, Kopieren/Einfügen, Ebenen, Zoom
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isTyping(e.target) || document.querySelector('.modal-backdrop, .preview')) return
      if (e.key === 'F5' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        ui.setPreviewOpen(true)
        return
      }
      if (useEditorUi.getState().activeArea !== 'canvas') return
      if (e.code === 'Space') {
        spaceDown.current = true
        setSpaceHeld(true)
        e.preventDefault()
        return
      }
      if (!data || !page) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const sel = page.elements.filter((el) => ui.selectedIds.includes(el.id))
      const movable = sel.filter((el) => !el.locked)

      if (e.key === 'PageDown' || e.key === 'PageUp') {
        // Bild↓/Bild↑: einen halben Bildschirm weiter (lange Seiten)
        e.preventDefault()
        const { zoom: z, pan: p, setView } = useEditorUi.getState()
        const h = viewport.current?.clientHeight ?? 600
        setView(z, { x: p.x, y: p.y + (e.key === 'PageDown' ? -h / 2 : h / 2) })
        return
      }
      if (e.key.startsWith('Arrow') && movable.length > 0) {
        e.preventDefault()
        const step = e.shiftKey ? 10 : 1
        const dx = key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0
        const dy = key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0
        commitFrames(
          new Map(
            movable.map((el) => [el.id, { ...el.frame, x: el.frame.x + dx, y: el.frame.y + dy }]),
          ),
          'commands.moveElement',
        )
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.length > 0) {
        e.preventDefault()
        execute(
          deleteElements(
            data,
            page.id,
            sel.map((el) => el.id),
          ),
        )
        ui.select([])
      } else if (e.key === 'Escape') {
        ui.select([])
      } else if (mod && key === 'a') {
        e.preventDefault()
        ui.select(page.elements.filter((el) => !el.locked && !el.hidden).map((el) => el.id))
      } else if (mod && (key === 'c' || key === 'x') && sel.length > 0) {
        e.preventDefault()
        ui.setClipboard(structuredClone(sel))
        if (key === 'x') {
          execute(
            deleteElements(
              data,
              page.id,
              sel.map((el) => el.id),
            ),
          )
          ui.select([])
        }
      } else if (mod && key === 'v' && ui.clipboard.length > 0) {
        e.preventDefault()
        const samePage = ui.clipboard.every((c) => page.elements.some((el) => el.id === c.id))
        addNew(cloneElements(ui.clipboard, samePage ? 20 : 0), 'commands.pasteElements')
      } else if (mod && key === 'd' && sel.length > 0) {
        e.preventDefault()
        addNew(cloneElements(sel, 20), 'commands.duplicateElements')
      } else if (mod && (e.code === 'BracketRight' || e.code === 'BracketLeft')) {
        // Taste statt Zeichen prüfen – mit Umschalt wird aus „[“ sonst „{“
        e.preventDefault()
        const forward = e.code === 'BracketRight'
        reorder(e.shiftKey ? (forward ? 'front' : 'back') : forward ? 'forward' : 'backward')
      } else if (mod && key === 'g') {
        e.preventDefault()
        group(!e.shiftKey)
      } else if (mod && key === '0') {
        e.preventDefault()
        fit()
      } else if (mod && (key === '+' || key === '=' || key === '-')) {
        e.preventDefault()
        const el = viewport.current!.getBoundingClientRect()
        const c = { x: el.width / 2, y: el.height / 2 }
        const next = Math.min(4, Math.max(0.05, zoom * (key === '-' ? 1 / 1.25 : 1.25)))
        ui.setView(next, {
          x: c.x - ((c.x - pan.x) * next) / zoom,
          y: c.y - ((c.y - pan.y) * next) / zoom,
        })
      }
    }
    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.code === 'Space') {
        spaceDown.current = false
        setSpaceHeld(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    data,
    page,
    ui.selectedIds,
    ui.clipboard,
    commitFrames,
    addNew,
    reorder,
    fit,
    zoom,
    pan,
    execute,
  ])

  // ---------------------------------------------------------------------------
  // Maus: Auswählen, Verschieben, Größe, Drehen, Rahmen ziehen, Ansicht schieben
  // ---------------------------------------------------------------------------

  const threshold = 8 / zoom
  const grid = ui.showGrid && ui.snap ? ui.gridSize : null

  function onPointerDown(e: React.PointerEvent): void {
    ui.setActiveArea('canvas')
    if (!page || e.button === 2) return
    const target = e.target as HTMLElement
    if (target.closest('textarea')) return
    // ✕ an Dialogboxen: Element entfernen (wie Entf)
    const closeId = target.closest<HTMLElement>('[data-close-element]')?.dataset['closeElement']
    if (closeId) {
      e.stopPropagation()
      execute(deleteElements(data!, page.id, [closeId as Id]))
      ui.select([])
      return
    }
    viewport.current?.setPointerCapture(e.pointerId)
    const point = toBoard(e.clientX, e.clientY)

    if (e.button === 1 || spaceDown.current) {
      interaction.current = { kind: 'pan', start: { x: e.clientX, y: e.clientY }, pan }
      setPanning(true)
      return
    }
    const handle = target.closest<HTMLElement>('[data-handle]')?.dataset['handle']
    const single = selected.length === 1 ? selected[0] : undefined
    if (handle && single && !single.locked) {
      interaction.current =
        handle === 'rotate'
          ? { kind: 'rotate', id: single.id, frame: single.frame }
          : { kind: 'resize', id: single.id, handle: handle as Handle, frame: single.frame }
      return
    }

    const hitId = target.closest<HTMLElement>('[data-element-id]')?.dataset['elementId'] as
      Id | undefined
    const hit = page.elements.find((el) => el.id === hitId && !el.locked)
    if (ui.editingTextId && hitId !== ui.editingTextId) ui.setEditingText(null)

    if (hit) {
      useProject.getState().selectAsset(null)
      const additive = e.shiftKey || e.ctrlKey || e.metaKey
      // Klick auf ein Gruppenmitglied wählt die ganze Gruppe – mit Alt nur das eine Element
      const targets = e.altKey ? [hit.id] : expandToGroups(page.elements, [hit.id])
      let ids = ui.selectedIds
      if (additive) {
        ids = ids.includes(hit.id)
          ? ids.filter((id) => !targets.includes(id))
          : [...new Set([...ids, ...targets])]
      } else if (!ids.includes(hit.id)) ids = targets
      ui.select(ids)
      const chosen = page.elements.filter((el) => ids.includes(el.id) && !el.locked)
      // Ein Wiederholer nimmt beim Verschieben alles mit, was in seinem Rahmen liegt
      const boxes = new Set(chosen.filter((el) => el.type === 'repeater').map((el) => el.id))
      const moving =
        boxes.size === 0
          ? chosen
          : page.elements.filter(
              (el) =>
                !el.locked &&
                (ids.includes(el.id) || boxes.has(repeaterOf(page, el)?.id ?? ('' as Id))),
            )
      if (moving.length > 0 && ids.includes(hit.id)) {
        interaction.current = {
          kind: 'move',
          start: point,
          frames: new Map(moving.map((el) => [el.id, el.frame])),
          box: boundsOf(moving.map((el) => el.frame))!,
          moved: false,
        }
      }
      return
    }
    const additive = e.shiftKey || e.ctrlKey || e.metaKey
    if (!additive) ui.select([])
    interaction.current = {
      kind: 'marquee',
      start: point,
      additive,
      base: additive ? ui.selectedIds : [],
    }
  }

  function onPointerMove(e: React.PointerEvent): void {
    const it = interaction.current
    if (!it || !page) return
    if (it.kind === 'pan') {
      ui.setView(zoom, {
        x: it.pan.x + e.clientX - it.start.x,
        y: it.pan.y + e.clientY - it.start.y,
      })
      return
    }
    const point = toBoard(e.clientX, e.clientY)
    const others = page.elements
      .filter((el) => !el.hidden && !ui.selectedIds.includes(el.id))
      .map((el) => el.frame)
    const targets = ui.snap ? snapTargets(board, others) : { xs: [], ys: [] }

    if (it.kind === 'move') {
      const rawDx = point.x - it.start.x
      const rawDy = point.y - it.start.y
      if (!it.moved && Math.hypot(rawDx, rawDy) < 3 / zoom) return
      it.moved = true
      const snap = ui.snap
        ? snapMove(it.box, rawDx, rawDy, targets, threshold, grid)
        : { dx: Math.round(rawDx), dy: Math.round(rawDy), guides: NO_DRAFT.guides }
      const frames = new Map<Id, Frame>()
      for (const [id, f] of it.frames) frames.set(id, { ...f, x: f.x + snap.dx, y: f.y + snap.dy })
      setDraft({ frames, guides: snap.guides, marquee: null })
    } else if (it.kind === 'resize') {
      const guides = { vertical: [] as number[], horizontal: [] as number[] }
      let p = point
      // Einrasten nur bei ungedrehten Elementen – sonst wäre es eher verwirrend
      if (ui.snap && it.frame.rotation === 0) {
        const sx =
          it.handle.includes('e') || it.handle.includes('w')
            ? snapValue(p.x, targets.xs, threshold, grid)
            : null
        const sy =
          it.handle.includes('n') || it.handle.includes('s')
            ? snapValue(p.y, targets.ys, threshold, grid)
            : null
        p = { x: sx?.value ?? p.x, y: sy?.value ?? p.y }
        if (sx?.guide != null) guides.vertical.push(sx.guide)
        if (sy?.guide != null) guides.horizontal.push(sy.guide)
      }
      setDraft({
        frames: new Map([
          [
            it.id,
            resizeFrame(it.frame, it.handle, p, keepsRatio(page.elements, it.id) !== e.shiftKey),
          ],
        ]),
        guides,
        marquee: null,
      })
    } else if (it.kind === 'rotate') {
      setDraft({
        frames: new Map([
          [it.id, { ...it.frame, rotation: rotationFor(it.frame, point, e.shiftKey) }],
        ]),
        guides: NO_DRAFT.guides,
        marquee: null,
      })
    } else if (it.kind === 'marquee') {
      const box = normalizeBox(it.start, point)
      setDraft({ ...NO_DRAFT, marquee: box })
      const inside = page.elements
        .filter((el) => !el.locked && !el.hidden && intersects(box, boundsOf([el.frame])!))
        .map((el) => el.id)
      ui.select(expandToGroups(page.elements, [...new Set([...it.base, ...inside])]))
    }
  }

  function onPointerUp(): void {
    const it = interaction.current
    interaction.current = null
    setPanning(false)
    if (it && draft.frames.size > 0) {
      const label =
        it.kind === 'resize'
          ? 'commands.resizeElement'
          : it.kind === 'rotate'
            ? 'commands.rotateElement'
            : 'commands.moveElement'
      commitFrames(draft.frames, label)
    }
    setDraft(NO_DRAFT)
  }

  function onDoubleClick(e: React.MouseEvent): void {
    // Die Arbeitsfläche hält beim Klicken den Mauszeiger fest – das Ziel des Doppelklicks ist
    // dann die Fläche selbst. Deshalb nachsehen, was wirklich unter dem Mauszeiger liegt.
    const under = document
      .elementsFromPoint(e.clientX, e.clientY)
      .find((n) => (n as HTMLElement).closest?.('[data-element-id]')) as HTMLElement | undefined
    const id = under?.closest<HTMLElement>('[data-element-id]')?.dataset['elementId']
    const el = page?.elements.find((x) => x.id === id)
    if (el?.type === 'text' && !el.locked) {
      ui.select([el.id])
      ui.setEditingText(el.id)
    }
  }

  function onDrop(e: React.DragEvent): void {
    const characterId = e.dataTransfer.getData(CHARACTER_DRAG_TYPE)
    if (characterId) {
      e.preventDefault()
      addDialogBox(characterId as Id, toBoard(e.clientX, e.clientY))
      return
    }
    const id = e.dataTransfer.getData(ASSET_DRAG_TYPE)
    const asset = assets.get(id)
    if (!asset || (asset.kind !== 'image' && asset.kind !== 'video')) return
    e.preventDefault()
    if (asset.kind === 'image') addImage(asset, toBoard(e.clientX, e.clientY))
    else addVideo(asset, toBoard(e.clientX, e.clientY))
  }

  // ---------------------------------------------------------------------------

  if (!page || !data) {
    return (
      <section className="canvas-area empty">
        <p className="muted">{t('canvas.noPage')}</p>
      </section>
    )
  }

  const frameOf = (el: PageElement): Frame => draft.frames.get(el.id) ?? el.frame
  const single = selected.length === 1 ? selected[0] : undefined
  const handleSize = 10 / zoom
  const line = 1 / zoom

  return (
    <section className="canvas-area">
      <CanvasToolbar
        onAddText={addText}
        onAddImage={(a) => addImage(a)}
        onAddObjectImage={addObjectImage}
        onAddDialogBox={() => addDialogBox(null)}
        onAddRepeater={addRepeater}
        onAddButton={addButton}
        onAddVideo={(a) => addVideo(a)}
        onAddRandom={addRandom}
        onAddControl={addControl}
        onFit={fit}
        onReorder={reorder}
        onArrange={arrange}
        onGroup={group}
        selectionCount={selected.length}
        groupSelected={selected.some((el) => el.groupId !== null)}
      />
      <div
        ref={viewport}
        className={panning || spaceHeld ? 'viewport panning' : 'viewport'}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        onDragOver={(e) => {
          if (
            e.dataTransfer.types.includes(ASSET_DRAG_TYPE) ||
            e.dataTransfer.types.includes(CHARACTER_DRAG_TYPE)
          )
            e.preventDefault()
        }}
        onDrop={onDrop}
        data-testid="canvas"
      >
        <VerticalScrollbar
          contentHeight={board.height * zoom}
          panY={pan.y}
          viewport={viewport}
          onScroll={(y) => ui.setView(zoom, { x: pan.x, y })}
        />
        <div
          className="stage"
          style={{
            width: board.width,
            height: board.height,
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          <div
            ref={boardRef}
            className="board"
            data-testid="board"
            style={{ width: board.width, height: board.height }}
          >
            <PageBackgroundView page={page} context={context} />
            {page.elements.map((el) => (
              <ElementView
                key={el.id}
                element={{
                  ...el,
                  frame: frameOf(el),
                  context: el.context ?? firstItem.get(el.id) ?? null,
                }}
                context={context}
              >
                {ui.editingTextId === el.id && el.type === 'text' ? (
                  <TextEditor
                    element={el as unknown as PageElement<TextProps>}
                    language={language}
                  />
                ) : undefined}
              </ElementView>
            ))}
            {/* Wiederholer: weitere Zellen blass als Vorschau (mit den Objekten der Art) */}
            <div className="repeater-ghosts">
              {ghosts.map(({ element, key }) => (
                <ElementView key={key} element={element} context={context} />
              ))}
            </div>
            {board.height > screenHeight && (
              // Gestrichelte Linien: hier endet jeweils ein Bildschirm
              <div className="screen-folds" style={{ backgroundSize: `100% ${screenHeight}px` }} />
            )}
            {ui.showGrid && (
              <div
                className="grid-overlay"
                style={{
                  backgroundSize: `${ui.gridSize}px ${ui.gridSize}px`,
                  backgroundImage: `linear-gradient(to right, var(--pw-grid) ${line}px, transparent ${line}px), linear-gradient(to bottom, var(--pw-grid) ${line}px, transparent ${line}px)`,
                }}
              />
            )}
          </div>

          {/* Auswahl, Anfasser und Hilfslinien liegen über der Seite (nicht abgeschnitten) */}
          <div className="overlay" style={{ width: board.width, height: board.height }}>
            {selected.map((el) => {
              const f = frameOf(el)
              return (
                <div
                  key={el.id}
                  className={el.locked ? 'selection locked' : 'selection'}
                  data-testid="selection"
                  style={{
                    left: f.x,
                    top: f.y,
                    width: f.width,
                    height: f.height,
                    transform: f.rotation ? `rotate(${f.rotation}deg)` : undefined,
                    borderWidth: 2 * line,
                  }}
                >
                  {single === el && !el.locked && el.type === 'dialogBox' && (
                    <span
                      className="element-close"
                      data-close-element={el.id}
                      data-testid="dialog-box-close"
                      title={t('canvas.removeDialogBox')}
                      style={{
                        width: handleSize * 2.2,
                        height: handleSize * 2.2,
                        top: -handleSize * 1.1,
                        right: -handleSize * 1.1,
                        fontSize: handleSize * 1.4,
                      }}
                    >
                      ✕
                    </span>
                  )}
                  {single === el && !el.locked && ui.editingTextId !== el.id && (
                    <>
                      {handlesFor(el).map((h) => (
                        <span
                          key={h}
                          className={`handle ${h}`}
                          data-handle={h}
                          style={{
                            width: handleSize,
                            height: handleSize,
                            margin: -handleSize / 2,
                            borderWidth: line * 1.5,
                          }}
                        />
                      ))}
                      <span
                        className="handle rotate"
                        data-handle="rotate"
                        title={t('canvas.rotate')}
                        style={{
                          width: handleSize * 1.2,
                          height: handleSize * 1.2,
                          top: -28 / zoom,
                          marginLeft: (-handleSize * 1.2) / 2,
                          borderWidth: line * 1.5,
                        }}
                      />
                    </>
                  )}
                </div>
              )
            })}
            {selected.length > 1 &&
              (() => {
                const b = boundsOf(selected.map(frameOf))!
                return (
                  <div
                    className="selection-group"
                    style={{
                      left: b.x,
                      top: b.y,
                      width: b.width,
                      height: b.height,
                      borderWidth: line,
                    }}
                  />
                )
              })()}
            {single && !single.hidden && (
              <AnchorLines
                frame={frameOf(single)}
                anchor={single.anchor}
                board={board}
                line={line}
              />
            )}
            {draft.guides.vertical.map((x) => (
              <div
                key={`v${x}`}
                className="guide"
                style={{ left: x, top: -4000, width: line, height: 8000 + board.height }}
              />
            ))}
            {draft.guides.horizontal.map((y) => (
              <div
                key={`h${y}`}
                className="guide"
                style={{ top: y, left: -4000, height: line, width: 8000 + board.width }}
              />
            ))}
            {draft.marquee && (
              <div
                className="marquee"
                style={{
                  left: draft.marquee.x,
                  top: draft.marquee.y,
                  width: draft.marquee.width,
                  height: draft.marquee.height,
                  borderWidth: line,
                }}
              />
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/** Text direkt auf der Seite bearbeiten. Übernehmen beim Verlassen oder mit Esc / Strg+Enter. */
function TextEditor({
  element,
  language,
}: {
  element: PageElement<TextProps>
  language: string
}): React.JSX.Element {
  const { data, execute } = useProject()
  const pageId = useEditorUi((s) => s.currentPageId)
  const setEditing = useEditorUi((s) => s.setEditingText)
  const p = element.props
  const initial = (p.text as Record<string, string | undefined>)[language] ?? ''
  // Strg+K: markierten Text als Text-Button – die neuen Links kommen mit dem Text zusammen ins Projekt
  const newLinks = useRef<TextLink[]>([])

  function commit(value: string): void {
    setEditing(null)
    if (!data || !pageId || (value === initial && newLinks.current.length === 0)) return
    const links = [...(p.links ?? []), ...newLinks.current]
    newLinks.current = []
    execute(
      updateElements(
        data,
        pageId,
        [
          {
            id: element.id,
            change: { props: { text: { ...p.text, [language]: value }, links } },
          },
        ],
        'commands.editText',
      ),
    )
  }

  return (
    <div style={textBoxStyle(p)}>
      <textarea
        autoFocus
        className="text-editor"
        defaultValue={initial}
        data-testid="text-editor"
        style={{
          ...textStyle(p),
          width: '100%',
          // Mitwachsend: Eingabefeld wächst beim Tippen mit
          ...(p.autoHeight
            ? ({ height: 'auto', fieldSizing: 'content', resize: 'none' } as React.CSSProperties)
            : { height: '100%' }),
        }}
        onFocus={(e) => e.currentTarget.select()}
        onPointerDown={(e) => e.stopPropagation()}
        onBlur={(e) => commit(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
            e.preventDefault()
            e.currentTarget.blur()
          }
          if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault()
            const ta = e.currentTarget
            const { selectionStart: a, selectionEnd: b, value } = ta
            const selected = value.slice(a, b)
            if (!selected.trim() || /[[\]|]/.test(selected)) return
            const link = createTextLink()
            newLinks.current.push(link)
            const wrapped = `[[${selected}|${link.id}]]`
            ta.value = value.slice(0, a) + wrapped + value.slice(b)
            ta.setSelectionRange(a + wrapped.length, a + wrapped.length)
          }
        }}
      />
    </div>
  )
}

/**
 * Zeigt, woran ein Element verankert ist: gestrichelte Linie vom Element zum Rand (bzw. zur Mitte),
 * an dem es auf breiteren oder höheren Bildschirmen „klebt“.
 */
function AnchorLines({
  frame,
  anchor,
  board,
  line,
}: {
  frame: Frame
  anchor: PageElement['anchor']
  board: { width: number; height: number }
  line: number
}): React.JSX.Element {
  const b = boundsOf([frame])!
  const cy = b.y + b.height / 2
  const cx = b.x + b.width / 2
  const lines: React.JSX.Element[] = []
  const h = (key: string, x1: number, x2: number, pin: number): void => {
    if (Math.abs(x2 - x1) < 1) return
    lines.push(
      <div
        key={key}
        className="anchor-line"
        style={{
          left: Math.min(x1, x2),
          top: cy,
          width: Math.abs(x2 - x1),
          borderTopWidth: 2 * line,
        }}
      />,
    )
    lines.push(
      <div
        key={`${key}p`}
        className="anchor-pin"
        style={{ left: pin, top: cy, width: 14 * line, height: 14 * line, margin: -7 * line }}
      />,
    )
  }
  const v = (key: string, y1: number, y2: number, pin: number): void => {
    if (Math.abs(y2 - y1) < 1) return
    lines.push(
      <div
        key={key}
        className="anchor-line vertical"
        style={{
          top: Math.min(y1, y2),
          left: cx,
          height: Math.abs(y2 - y1),
          borderLeftWidth: 2 * line,
        }}
      />,
    )
    lines.push(
      <div
        key={`${key}p`}
        className="anchor-pin"
        style={{ left: cx, top: pin, width: 14 * line, height: 14 * line, margin: -7 * line }}
      />,
    )
  }
  const hz = anchor.horizontal
  const vt = anchor.vertical
  if (hz === 'start' || hz === 'stretch') h('l', 0, b.x, 0)
  if (hz === 'end' || hz === 'stretch') h('r', b.x + b.width, board.width, board.width)
  if (hz === 'center') h('c', cx, board.width / 2, board.width / 2)
  if (vt === 'start' || vt === 'stretch') v('t', 0, b.y, 0)
  if (vt === 'end' || vt === 'stretch') v('b', b.y + b.height, board.height, board.height)
  if (vt === 'center') v('m', cy, board.height / 2, board.height / 2)
  return <>{lines}</>
}

/** Mitwachsende Texte: nur Breite ziehen (die Höhe ergibt sich aus dem Text). */
/** Bilder und Videos mit gesperrtem Seitenverhältnis (Umschalttaste kehrt es beim Ziehen um) */
function keepsRatio(elements: readonly PageElement[], id: Id): boolean {
  const el = elements.find((x) => x.id === id)
  return (
    (el?.type === 'image' || el?.type === 'video') &&
    (el.props as { lockRatio?: boolean }).lockRatio === true
  )
}

function handlesFor(el: PageElement): typeof HANDLES {
  const auto = el.type === 'text' && (el.props as unknown as TextProps).autoHeight
  return auto ? HANDLES.filter((h) => h === 'e' || h === 'w') : HANDLES
}

const SCROLL_MARGIN = 32

/**
 * Bildlaufleiste rechts – erscheint, sobald die Seite (beim aktuellen Zoom) höher ist als der
 * sichtbare Bereich. Ziehen am Balken oder Klick in die Leiste schiebt die Seite.
 */
function VerticalScrollbar({
  contentHeight,
  panY,
  viewport,
  onScroll,
}: {
  contentHeight: number
  panY: number
  viewport: React.RefObject<HTMLDivElement | null>
  onScroll: (panY: number) => void
}): React.JSX.Element | null {
  const { t } = useTranslation()
  const [height, setHeight] = useState(0)
  const drag = useRef<{ startY: number; startPan: number } | null>(null)

  useEffect(() => {
    const el = viewport.current
    if (!el) return
    const update = (): void => setHeight(el.clientHeight)
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [viewport])

  const total = contentHeight + SCROLL_MARGIN * 2
  if (height === 0 || total <= height) return null
  const range = total - height
  // panY = SCROLL_MARGIN → ganz oben, panY = height - contentHeight - SCROLL_MARGIN → ganz unten
  const position = Math.min(1, Math.max(0, (SCROLL_MARGIN - panY) / range))
  const thumb = Math.max(40, (height / total) * height)
  const top = position * (height - thumb)
  const toPan = (pos: number): number => SCROLL_MARGIN - Math.min(1, Math.max(0, pos)) * range

  return (
    <div
      className="v-scrollbar"
      title={t('canvas.scrollHint')}
      data-testid="canvas-scrollbar"
      onPointerDown={(e) => {
        e.stopPropagation()
        if (e.target !== e.currentTarget) return
        // Klick in die Leiste: Balken springt dorthin
        const rect = e.currentTarget.getBoundingClientRect()
        onScroll(toPan((e.clientY - rect.top - thumb / 2) / (height - thumb)))
      }}
    >
      <div
        className="v-scrollbar-thumb"
        style={{ top, height: thumb }}
        data-testid="canvas-scrollbar-thumb"
        onPointerDown={(e) => {
          e.stopPropagation()
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { startY: e.clientY, startPan: panY }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          const moved = (e.clientY - d.startY) / (height - thumb)
          onScroll(Math.min(SCROLL_MARGIN, Math.max(toPan(1), d.startPan - moved * range)))
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
    </div>
  )
}
