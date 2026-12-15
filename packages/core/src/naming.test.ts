import { describe, expect, it } from 'vitest'
import { projectFolderName, safeFileStem } from './naming'

describe('projectFolderName', () => {
  it('ersetzt Umlaute und behält Leerzeichen', () => {
    expect(projectFolderName('Auslöser Mini')).toBe('Ausloeser Mini')
  })
  it('entfernt verbotene Zeichen und Punkte am Ende', () => {
    expect(projectFolderName('Mein: Spiel? / Teil 2...')).toBe('Mein Spiel Teil 2')
  })
  it('nutzt einen Ersatznamen, wenn nichts übrig bleibt', () => {
    expect(projectFolderName('???')).toBe('Projekt')
  })
  it('vermeidet reservierte Windows-Namen', () => {
    expect(projectFolderName('con')).toBe('con_')
  })
})

describe('safeFileStem', () => {
  it('macht klein, ersetzt Umlaute und Leerzeichen', () => {
    expect(safeFileStem('Kamera Größe 2')).toBe('kamera_groesse_2')
  })
  it('entfernt Akzente und Sonderzeichen', () => {
    expect(safeFileStem('Café & Bär!')).toBe('cafe_baer')
  })
  it('nutzt einen Ersatznamen', () => {
    expect(safeFileStem('***')).toBe('datei')
  })
})
