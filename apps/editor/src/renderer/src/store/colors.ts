import {
  pushRecentColor,
  updateLibrary,
  validateColorLibrary,
  type ColorLibrary,
  type Id,
} from '@pathwerk/core'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

/**
 * Farben, die für Pathwerk allgemein gelten (nicht im Projekt gespeichert):
 * die zuletzt benutzten Farben und Bibliotheken „für alle Projekte“.
 */
interface ColorState {
  recent: string[]
  globalLibraries: ColorLibrary[]
  pushRecent(color: string): void
  addGlobal(library: ColorLibrary): void
  changeGlobal(id: Id, change: (lib: ColorLibrary) => ColorLibrary): void
  removeGlobal(id: Id): void
}

export const useColors = create<ColorState>()(
  persist(
    (set) => ({
      recent: [],
      globalLibraries: [],
      pushRecent: (color) => set((s) => ({ recent: pushRecentColor(s.recent, color) })),
      addGlobal: (library) => set((s) => ({ globalLibraries: [...s.globalLibraries, library] })),
      changeGlobal: (id, change) =>
        set((s) => ({ globalLibraries: updateLibrary(s.globalLibraries, id, change) })),
      removeGlobal: (id) =>
        set((s) => ({ globalLibraries: s.globalLibraries.filter((l) => l.id !== id) })),
    }),
    {
      name: 'pathwerk.colors',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      // Beschädigte Einträge beim Laden aussortieren
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ColorState>
        return {
          ...current,
          recent: Array.isArray(p.recent) ? p.recent.slice(0, 10) : [],
          globalLibraries: Array.isArray(p.globalLibraries)
            ? p.globalLibraries.filter(validateColorLibrary)
            : [],
        }
      },
    },
  ),
)
