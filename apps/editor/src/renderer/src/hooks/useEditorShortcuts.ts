import { AUTOSAVE_INTERVAL_MS } from '@pathwerk/core'
import { useEffect } from 'react'
import { useProject } from '../store/project'

/** Tastenkürzel wie in PowerPoint: Strg+Z, Strg+Y / Strg+Umschalt+Z, Strg+S (auf dem Mac ⌘). */
export function useEditorShortcuts(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return
      // In Textfeldern übernimmt das Feld selbst Rückgängig/Wiederholen für den Text
      const target = e.target as HTMLElement | null
      const inField = target?.matches('input[type="text"], textarea, [contenteditable="true"]')
      const key = e.key.toLowerCase()
      const { undo, redo, save } = useProject.getState()

      if (key === 's') {
        e.preventDefault()
        if (inField) target?.blur() // Eingabe übernehmen, bevor gespeichert wird
        void save()
      } else if (!inField && key === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      } else if (!inField && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled])
}

/** Speichert alle 2 Minuten automatisch, wenn es Änderungen gibt. */
export function useAutosave(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const timer = window.setInterval(() => {
      const { dirty, save } = useProject.getState()
      if (dirty) void save()
    }, AUTOSAVE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [enabled])
}
