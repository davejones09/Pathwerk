/**
 * Grundregel 6: Jede Bearbeitung ist ein Befehl mit „ausführen“ und „rückgängig“.
 * Befehle verändern den Zustand nicht direkt, sondern liefern einen neuen Zustand zurück.
 */
export interface Command<S> {
  /** i18n-Schlüssel für die Anzeige, z. B. „Rückgängig: Projektname ändern“ */
  readonly labelKey: string
  apply(state: S): S
  revert(state: S): S
}

interface Entry<S> {
  seq: number
  command: Command<S>
}

/** Verwaltet Rückgängig/Wiederholen und merkt sich, ob seit dem Speichern etwas geändert wurde. */
export class CommandHistory<S> {
  private done: Entry<S>[] = []
  private undone: Entry<S>[] = []
  private nextSeq = 1
  /** Laufnummer des obersten Befehls zum Zeitpunkt des letzten Speicherns (0 = Ausgangszustand). */
  private savedSeq = 0

  constructor(private readonly limit = 200) {}

  execute(state: S, command: Command<S>): S {
    const next = command.apply(state)
    this.done.push({ seq: this.nextSeq++, command })
    if (this.done.length > this.limit) this.done.shift()
    this.undone = []
    return next
  }

  /**
   * Eine automatische Folge-Änderung (z. B. Texthöhe nach dem Tippen angepasst) an den letzten
   * Schritt anhängen – ein Strg+Z nimmt dann beides zurück. Ohne letzten Schritt wird sie ein
   * eigener Schritt. Wiederholen-Liste bleibt erhalten.
   */
  amend(state: S, command: Command<S>): S {
    const next = command.apply(state)
    const last = this.done.pop()
    if (!last) {
      this.done.push({ seq: this.nextSeq++, command })
      return next
    }
    const previous = last.command
    this.done.push({
      seq: this.nextSeq++,
      command: {
        labelKey: previous.labelKey,
        apply: (s) => command.apply(previous.apply(s)),
        revert: (s) => previous.revert(command.revert(s)),
      },
    })
    return next
  }

  undo(state: S): S {
    const entry = this.done.pop()
    if (!entry) return state
    this.undone.push(entry)
    return entry.command.revert(state)
  }

  redo(state: S): S {
    const entry = this.undone.pop()
    if (!entry) return state
    this.done.push(entry)
    return entry.command.apply(state)
  }

  get canUndo(): boolean {
    return this.done.length > 0
  }

  get canRedo(): boolean {
    return this.undone.length > 0
  }

  get undoLabelKey(): string | null {
    return this.done.at(-1)?.command.labelKey ?? null
  }

  get redoLabelKey(): string | null {
    return this.undone.at(-1)?.command.labelKey ?? null
  }

  /** Nach dem Speichern aufrufen. */
  markSaved(): void {
    this.savedSeq = this.currentSeq
  }

  /** Gibt es Änderungen seit dem letzten Speichern? (Auch Rückgängig über den Speicherpunkt hinaus zählt.) */
  get isDirty(): boolean {
    return this.currentSeq !== this.savedSeq
  }

  clear(): void {
    this.done = []
    this.undone = []
    this.savedSeq = 0
  }

  private get currentSeq(): number {
    return this.done.at(-1)?.seq ?? 0
  }
}

/**
 * Hilfsfunktion für den häufigsten Fall: ein einzelnes Feld auf einen neuen Wert setzen.
 * Der alte Wert wird beim Erzeugen gemerkt.
 */
export function setFieldCommand<S extends object, K extends keyof S>(
  labelKey: string,
  current: S,
  key: K,
  value: S[K],
): Command<S> {
  const previous = current[key]
  return {
    labelKey,
    apply: (state) => ({ ...state, [key]: value }),
    revert: (state) => ({ ...state, [key]: previous }),
  }
}
