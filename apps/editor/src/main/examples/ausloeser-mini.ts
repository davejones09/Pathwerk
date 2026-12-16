import {
  addAchievement,
  addCharacter,
  createAchievement,
  createCharacter,
  createCharacterValue,
  createDialogAnswer,
  createDialogLine,
  addCalendarEvent,
  addObject,
  addObjectType,
  createField,
  createGameObject,
  createObjectType,
  addElements,
  addNode,
  addPage,
  addRule,
  addVariable,
  createCalendarEvent,
  createElement,
  createNode,
  createPage,
  createProject,
  createRule,
  createVariable,
  defaultCalendarSettings,
  emptyProjectData,
  setButtonTarget,
  setNodeOutput,
  setStartPage,
  updateCalendarSettings,
  updateElements,
  updateNode,
  type Command,
  type Id,
  type PageElement,
  type ProjectData,
} from '@pathwerk/core'

/**
 * Testspiel „Auslöser Mini“ (CLAUDE.md, Testprojekt): eine kleine Version des Fotografen-Spiels –
 * Geld, Ruf, Kamera-Shop mit Preis, Shootings über den Tag, Miete alle 7 Tage, Versicherung jeden
 * Monatsersten, Pleite bei Schulden, Einstellungsmenü mit Regler und Schalter. Ohne Medien, damit es klein bleibt.
 * Erzeugt wird es aus denselben Befehlen wie im Editor; gespeichert liegt es in `examples/ausloeser-mini/`.
 */

const ctx = { language: 'de' as const, orientation: 'landscape' as const }

export function buildAusloeserMini(): ProjectData {
  let d = emptyProjectData(createProject({ name: 'Auslöser Mini' }))
  const run = (c: Command<ProjectData> | null): void => {
    if (c) d = c.apply(d)
  }

  // Werte
  for (const v of [
    { ...createVariable('geld', 'number', 300), min: -1000, description: 'Kontostand in Euro' },
    {
      ...createVariable('ruf', 'number', 0),
      min: 0,
      max: 100,
      description: 'Ansehen als Fotograf',
    },
    createVariable('kamera', 'bool', false),
    { ...createVariable('preis', 'number', 250), description: 'Preis der Einsteiger-Kamera' },
    createVariable('profi', 'bool', false),
    { ...createVariable('profipreis', 'number', 900), description: 'Preis der Profi-Kamera' },
  ])
    run(addVariable(d, v))

  // Spielzeit: Tage mit Tageszeiten, echter Kalender ab Montag, 4. Januar 2027
  run(
    updateCalendarSettings(d, {
      ...defaultCalendarSettings(),
      enabled: true,
      unit: 'dayparts',
      calendar: 'real',
      startDate: { year: 2027, month: 1, day: 4 },
      dateFormat: 'WW, T. MMMM JJJJ',
    }),
  )

  // Seiten
  const title = createPage('Titel')
  const studio = createPage('Studio')
  const shop = createPage('Shop')
  const broke = createPage('Pleite')
  const options = createPage('Einstellungen')
  for (const p of [title, studio, shop, broke, options]) run(addPage(d, p))
  run(setStartPage(d, title.id))

  const text = (name: string, y: number): PageElement =>
    createElement('text', ctx, { name, center: { x: 960, y } })
  const button = (name: string, x: number, y: number): PageElement =>
    createElement('button', ctx, { name, center: { x, y } })

  const titleText = text('Titel', 300)
  const newGame = button('Neues Spiel', 960, 600)
  const toOptions = button('Einstellungen', 960, 760)
  run(addElements(d, title.id, [titleText, newGame, toOptions]))

  const status = text('Status', 120)
  const toShop = button('Zum Shop', 560, 820)
  const shoot = button('Shooting', 960, 820)
  const sleep = button('Schlafen', 1360, 820)
  run(addElements(d, studio.id, [status, toShop, shoot, sleep]))

  const offer = text('Angebot', 300)
  const owned = text('Gekauft', 300)
  const buy = button('Kaufen', 760, 600)
  const buyPro = button('Profi kaufen', 1160, 600)
  const back = button('Zurück', 960, 820)
  run(addElements(d, shop.id, [offer, owned, buy, buyPro, back]))

  const brokeText = text('Pleite', 300)
  const toMenu = button('Zum Hauptmenü', 960, 700)
  run(addElements(d, broke.id, [brokeText, toMenu]))

  // Einstellungsmenü (Etappe 5f): Regler für die Musik, Schalter für Untertitel
  const optionsText = text('Überschrift', 200)
  const musicSlider = createElement('slider', ctx, { name: 'Musik', center: { x: 960, y: 420 } })
  const subtitleToggle = createElement('toggle', ctx, {
    name: 'Untertitel',
    center: { x: 960, y: 580 },
  })
  const optionsBack = button('Fertig', 960, 820)
  run(addElements(d, options.id, [optionsText, musicSlider, subtitleToggle, optionsBack]))

  const label = (de: string) => ({ label: { de } })
  const say = (de: string) => ({ text: { de } })
  run(
    updateElements(d, title.id, [
      { id: titleText.id, change: { props: say('Auslöser Mini') } },
      { id: newGame.id, change: { props: label('Neues Spiel') } },
      { id: toOptions.id, change: { props: label('Einstellungen') } },
    ]),
  )
  run(
    updateElements(d, options.id, [
      {
        id: optionsText.id,
        change: { props: say('Einstellungen\nMusik: {lautstaerke_musik} %') },
      },
      { id: musicSlider.id, change: { props: { target: 'lautstaerke_musik' } } },
      { id: subtitleToggle.id, change: { props: { target: 'untertitel' } } },
      { id: optionsBack.id, change: { props: label('Fertig') } },
    ]),
  )
  run(
    updateElements(d, studio.id, [
      {
        id: status.id,
        change: { props: say('{datum} · {tageszeit}\nGeld: {geld} € · Ruf: {ruf}') },
      },
      { id: toShop.id, change: { props: label('Zum Shop') } },
      {
        id: shoot.id,
        change: {
          props: {
            ...label('Shooting machen'),
            enabledIf: 'kamera',
            disabledHint: { de: 'Ohne Kamera kein Shooting – kauf dir erst eine im Shop!' },
          },
        },
      },
      {
        id: sleep.id,
        change: {
          props: {
            ...label('Schlafen'),
            actions: [{ type: 'time', mode: 'nextDay', amount: 1, unit: 'days', target: 0 }],
          },
        },
      },
    ]),
  )
  run(
    updateElements(d, shop.id, [
      {
        id: offer.id,
        change: { props: say('Einsteiger-Kamera: {preis} €'), visibleIf: 'nicht kamera' },
      },
      { id: owned.id, change: { props: say('✔ Kamera gekauft'), visibleIf: 'kamera' } },
      {
        id: buy.id,
        change: {
          visibleIf: 'nicht kamera',
          props: {
            ...label('Kaufen'),
            enabledIf: 'geld >= preis',
            disabledHint: { de: 'Zu wenig Geld – du hast nur {geld} €.' },
          },
        },
      },
      {
        id: buyPro.id,
        change: {
          visibleIf: 'nicht profi',
          props: {
            ...label('Profi kaufen ({profipreis} €)'),
            enabledIf: 'geld >= profipreis',
            disabledHint: { de: 'Zu wenig Geld – du hast nur {geld} €.' },
          },
        },
      },
      { id: back.id, change: { props: label('Zurück') } },
    ]),
  )
  run(
    updateElements(d, broke.id, [
      { id: brokeText.id, change: { props: say('Pleite! Die Bank hat dein Studio geschlossen.') } },
      { id: toMenu.id, change: { props: label('Zum Hauptmenü') } },
    ]),
  )

  // Logik-Kästen
  let slot = 0
  // „Werte ändern“ mit einem einzigen Eintrag
  const single = (actions: Record<string, unknown>[]) => ({
    entries: [{ id: 'out', name: '', actions }],
  })
  const node = (type: string, name: string, props: Record<string, unknown>): Id => {
    const n = createNode(d, type, name)
    // unter den Seiten in einer Reihe, damit im Ablauf nichts übereinanderliegt
    run(addNode(d, n, { x: 300 + slot++ * 300, y: 700 }))
    run(updateNode(d, n.id, { props }))
    return n.id
  }
  const start = node(
    'actions',
    'Neues Spiel',
    single([
      { type: 'change', formula: 'geld = 300' },
      { type: 'change', formula: 'ruf = 0' },
      { type: 'change', formula: 'kamera = falsch' },
      { type: 'change', formula: 'profi = falsch' },
    ]),
  )
  const fee = node(
    'actions',
    'Honorar',
    single([
      { type: 'change', formula: 'geld += 80 + ruf + wenn(profi; 50; 0)' },
      { type: 'change', formula: 'ruf += 10' },
      { type: 'message', text: { de: 'Shooting erledigt! Kontostand {geld} €, Ruf {ruf}.' } },
    ]),
  )
  const later = node('time', 'Zeit vergeht', {
    action: { type: 'time', mode: 'advance', amount: 1, unit: 'parts', target: 0 },
  })
  const goBack = node('back', 'Zurück', {})
  // Kameraladen: ein Kasten, je Kamera ein Eintrag mit eigenem Ein- und Ausgang
  const purchase = node('actions', 'Kamera kaufen', {
    entries: [
      {
        id: 'out',
        name: 'Einsteiger-Kamera',
        actions: [
          { type: 'change', formula: 'geld -= preis' },
          { type: 'change', formula: 'kamera = wahr' },
          { type: 'message', text: { de: 'Kamera gekauft! Restguthaben {geld} €.' } },
        ],
      },
      {
        id: 'eprofi',
        name: 'Profi-Kamera',
        actions: [
          { type: 'change', formula: 'geld -= profipreis' },
          { type: 'change', formula: 'kamera = wahr' },
          { type: 'change', formula: 'profi = wahr' },
          { type: 'message', text: { de: 'Profi-Kamera gekauft! Restguthaben {geld} €.' } },
        ],
      },
    ],
  })

  run(setButtonTarget(d, title.id, newGame.id, start))
  run(setNodeOutput(d, start, 'out', { kind: 'page', pageId: studio.id }))
  run(setButtonTarget(d, studio.id, toShop.id, shop.id))
  run(setButtonTarget(d, studio.id, shoot.id, fee))
  run(setNodeOutput(d, fee, 'out', { kind: 'node', nodeId: later }))
  run(setNodeOutput(d, later, 'out', { kind: 'page', pageId: studio.id }))
  run(setButtonTarget(d, shop.id, buy.id, purchase))
  run(setButtonTarget(d, shop.id, buyPro.id, `${purchase}#eprofi` as Id))
  run(setNodeOutput(d, purchase, 'eprofi', { kind: 'node', nodeId: goBack }))
  run(setNodeOutput(d, purchase, 'out', { kind: 'node', nodeId: goBack }))
  run(setButtonTarget(d, shop.id, back.id, goBack))
  run(setButtonTarget(d, broke.id, toMenu.id, title.id))
  run(setButtonTarget(d, title.id, toOptions.id, options.id))
  run(setButtonTarget(d, options.id, optionsBack.id, title.id))

  // Regeln: Miete alle 7 Tage, Pleite bei Schulden
  run(
    addRule(d, {
      ...createRule('Miete alle 7 Tage'),
      trigger: { kind: 'valueChange', name: 'tag' },
      condition: 'tag % 7 = 0',
      actions: [
        { type: 'change', formula: 'geld -= 300' },
        { type: 'message', text: { de: 'Studiomiete: 300 € abgebucht. Kontostand {geld} €.' } },
      ],
    }),
  )
  run(
    addRule(d, {
      ...createRule('Pleite'),
      trigger: { kind: 'valueChange', name: 'geld' },
      condition: 'geld < 0',
      goto: broke.id,
    }),
  )
  // Ereignis: Versicherung jeden Monatsersten
  run(
    addCalendarEvent(d, {
      ...createCalendarEvent('Versicherung'),
      when: { kind: 'monthly', day: 1 },
      actions: [
        { type: 'change', formula: 'geld -= 40' },
        { type: 'message', text: { de: 'Versicherung: 40 € abgebucht.' } },
      ],
    }),
  )
  // Personen, Orte & Objekte: Kameras als Objekte, Kameraladen mit Wiederholer
  const kamera = createObjectType('Kamera', '📷')
  const preisFeld = { ...createField('preis'), initial: 0 }
  const qualitaet = { ...createField('qualitaet'), initial: 1 }
  const besitzt = { ...createField('besitzt', 'bool'), mode: 'state' as const }
  kamera.fields = [preisFeld, qualitaet, besitzt]
  run(addObjectType(d, kamera))
  for (const [key, name, preis, q, info] of [
    ['kompakt', 'Kompaktkamera', 150, 1, 'Klein und günstig.'],
    ['spiegelreflex', 'Spiegelreflex', 600, 2, 'Der Klassiker für Profis.'],
    ['vollformat', 'Vollformat', 1500, 3, 'Beste Bildqualität.'],
  ] as const) {
    const o = createGameObject(kamera, key, name, 'de')
    o.values = { [preisFeld.id]: preis, [qualitaet.id]: q }
    o.description = { de: info }
    run(addObject(d, o))
  }
  const laden = createPage('Kameraladen')
  run(addPage(d, laden))
  const liste = createElement('repeater', ctx, {
    name: 'Kameraliste',
    center: { x: 400, y: 450 },
    size: { width: 520, height: 300 },
  })
  liste.props = { ...liste.props, typeId: kamera.id, filter: 'nicht besitzt', sortBy: 'preis' }
  const zeile = createElement('text', ctx, {
    name: 'Kamera',
    center: { x: 400, y: 380 },
    size: { width: 480, height: 120 },
  })
  const kaufen = createElement('button', ctx, {
    name: 'Kamera kaufen',
    center: { x: 400, y: 530 },
    size: { width: 300, height: 90 },
  })
  const fertig = button('Zurück ins Studio', 960, 960)
  run(addElements(d, laden.id, [liste, zeile, kaufen, fertig]))
  run(
    updateElements(d, laden.id, [
      { id: zeile.id, change: { props: say('{name} – {preis} €') } },
      {
        id: kaufen.id,
        change: {
          props: {
            ...label('Kaufen'),
            enabledIf: 'geld >= preis',
            disabledHint: { de: '{name} kostet {preis} € – du hast nur {geld} €.' },
          },
        },
      },
      { id: fertig.id, change: { props: label('Zurück ins Studio') } },
    ]),
  )
  const toLaden = button('Kameraladen', 960, 960)
  run(addElements(d, studio.id, [toLaden]))
  run(updateElements(d, studio.id, [{ id: toLaden.id, change: { props: label('Kameraladen') } }]))
  // Ein Kasten für alle Kameras: rechnet mit der Kamera des angeklickten Buttons
  const ladenKauf = node(
    'actions',
    'Kamera aus dem Laden',
    single([
      { type: 'change', formula: 'geld -= preis' },
      { type: 'change', formula: 'besitzt = wahr' },
      { type: 'change', formula: 'kamera = wahr' },
      { type: 'message', text: { de: '{name} gekauft! Restguthaben {geld} €.' } },
    ]),
  )
  run(setButtonTarget(d, laden.id, kaufen.id, ladenKauf))
  run(setNodeOutput(d, ladenKauf, 'out', { kind: 'page', pageId: laden.id }))
  run(setButtonTarget(d, laden.id, fertig.id, studio.id))
  run(setButtonTarget(d, studio.id, toLaden.id, laden.id))

  // ---------------------------------------------------------------------------
  // Etappe 6: Anzeigen, Erfolg, Figur mit Dialog, Inventar, Zufall
  // ---------------------------------------------------------------------------
  const rufBalken = createElement('bar', ctx, { name: 'Ruf-Balken', center: { x: 960, y: 220 } })
  rufBalken.props = { ...rufBalken.props, value: 'ruf', max: '100', label: 'value' }
  const kontoVerlauf = createElement('chart', ctx, {
    name: 'Kontostand',
    center: { x: 1500, y: 450 },
    size: { width: 600, height: 300 },
  })
  kontoVerlauf.props = {
    ...kontoVerlauf.props,
    kind: 'line',
    source: 'history',
    history: 'geld',
    record: 'day',
    points: 14,
  }
  const tipp = createElement('tutorialHint', ctx, { name: 'Tipp', center: { x: 960, y: 640 } })
  tipp.props = { ...tipp.props, text: { de: 'Shootings bringen Geld und Ruf.' }, arrow: 'down' }
  const strasse = button('Straßenfotos', 560, 960)
  const ansprechen = button('Anna ansprechen', 1360, 960)
  run(addElements(d, studio.id, [rufBalken, kontoVerlauf, tipp, strasse, ansprechen]))
  run(
    updateElements(d, studio.id, [
      { id: strasse.id, change: { props: label('Straßenfotos') } },
      { id: ansprechen.id, change: { props: label('Anna ansprechen') } },
    ]),
  )

  // Erfolg: automatisch beim ersten Shooting (Ruf steigt)
  run(
    addAchievement(d, {
      ...createAchievement('erstes_shooting', 'Erstes Shooting', 'de'),
      description: { de: 'Dein erstes bezahltes Shooting.' },
      condition: 'ruf >= 10',
    }),
  )

  // Zubehör im Inventar
  const zubehoer = createObjectType('Zubehör', '🔋')
  run(addObjectType(d, zubehoer))
  run(addObject(d, createGameObject(zubehoer, 'akku', 'Ersatz-Akku', 'de')))

  // Figur Anna mit Dialog: bezahlter Auftrag nur mit Kamera
  const anna = { ...createCharacter('anna', 'Anna', 'de'), color: '#4caf6e' }
  anna.values = [{ ...createCharacterValue('sympathie'), initial: 10 }]
  run(addCharacter(d, anna))
  const gespraech = node('dialog', 'Anna fragt', {
    lines: [
      { ...createDialogLine(anna.id), text: { de: 'Hallo! Machst du Fotos von meinem Café?' } },
      { ...createDialogLine(anna.id), text: { de: 'Ich zahle 50 € und lege einen Akku drauf.' } },
    ],
    answers: [
      { ...createDialogAnswer(), id: 'ajaa', text: { de: 'Gerne!' }, condition: 'kamera' },
      { ...createDialogAnswer(), id: 'anein', text: { de: 'Heute nicht.' }, condition: '' },
    ],
  })
  const annaAuftrag = node(
    'actions',
    'Annas Auftrag',
    single([
      { type: 'change', formula: 'geld += 50' },
      { type: 'change', formula: 'anna.sympathie += 5' },
      {
        type: 'inventory',
        objectId: d.objects.find((o) => o.key === 'akku')!.id,
        mode: 'add',
        amount: '',
      },
      { type: 'message', text: { de: 'Anna ist begeistert! Akkus: {akku.anzahl}.' } },
    ]),
  )
  run(setButtonTarget(d, studio.id, ansprechen.id, gespraech))
  run(setNodeOutput(d, gespraech, 'ajaa', { kind: 'node', nodeId: annaAuftrag }))
  run(setNodeOutput(d, gespraech, 'anein', { kind: 'page', pageId: studio.id }))
  run(setNodeOutput(d, annaAuftrag, 'out', { kind: 'page', pageId: studio.id }))

  // Straßenfotos: 70 % klappt, 30 % Panne
  const glueck = node('random', 'Klappt es?', {
    rows: [
      { id: 'zklappt', name: 'klappt', weight: '70' },
      { id: 'zpanne', name: 'Panne', weight: '30' },
    ],
  })
  const verkauft = node(
    'actions',
    'Fotos verkauft',
    single([{ type: 'change', formula: 'geld += 20' }]),
  )
  const panne = node(
    'actions',
    'Panne',
    single([{ type: 'message', text: { de: 'Mist – die Speicherkarte ist voll.' } }]),
  )
  run(setButtonTarget(d, studio.id, strasse.id, glueck))
  run(setNodeOutput(d, glueck, 'zklappt', { kind: 'node', nodeId: verkauft }))
  run(setNodeOutput(d, glueck, 'zpanne', { kind: 'node', nodeId: panne }))
  run(setNodeOutput(d, verkauft, 'out', { kind: 'page', pageId: studio.id }))
  run(setNodeOutput(d, panne, 'out', { kind: 'page', pageId: studio.id }))
  return d
}
