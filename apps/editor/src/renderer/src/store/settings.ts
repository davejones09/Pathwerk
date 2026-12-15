import { DEFAULT_LANGUAGE, isLanguage, type Language } from '@pathwerk/core'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type Theme = 'dark' | 'light'

interface SettingsState {
  language: Language
  theme: Theme
  setLanguage: (language: Language) => void
  setTheme: (theme: Theme) => void
}

/** Erste Sprache: die des Systems, falls Pathwerk sie kann – sonst Deutsch. */
function detectLanguage(): Language {
  const system = typeof navigator !== 'undefined' ? navigator.language.slice(0, 2) : ''
  return isLanguage(system) ? system : DEFAULT_LANGUAGE
}

// Editor-Einstellungen (nicht Teil eines Projekts) – werden im Browser-Speicher von Electron gemerkt
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      language: detectLanguage(),
      theme: 'dark',
      setLanguage: (language) => set({ language }),
      setTheme: (theme) => set({ theme }),
    }),
    { name: 'pathwerk.settings', storage: createJSONStorage(() => localStorage), version: 1 },
  ),
)
