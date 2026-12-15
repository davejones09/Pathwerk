# CLAUDE.md – Pathwerk

Leitfaden für Claude Code. Lies diese Datei zu Beginn jeder Sitzung vollständig.
Der ausführliche Projektplan liegt als Claude Doc „Pathwerk – Projektplan“ vor; diese Datei ist die verbindliche Kurzfassung für die Entwicklung.

---

## 1. Worum es geht

**Pathwerk** ist ein Desktop-Programm (Windows und macOS), mit dem man interaktive Spiele und Geschichten **ohne Programmieren** baut.

- Seiten gestaltet man wie in PowerPoint (Bilder, Texte, Buttons, Videos …).
- In einem **Node-Editor** werden Seiten verbunden: Jeder Button auf einer Seite erzeugt automatisch einen **Anker**, der per Maus mit einer anderen Seite oder einem Logik-Knoten verbunden wird.
- Spiele werden als **Web-Version** (itch.io, eigene Seite, Handy-Browser) und als **Desktop-App** (.exe / .app) exportiert.

**Erstes echtes Projekt:** das Fotografen-Spiel „Auslöser“. Pathwerk ist gut genug, wenn sich dieses Spiel komplett ohne Code nachbauen lässt.

**Langfristig:** Pathwerk soll auch von anderen genutzt und eventuell verkauft werden.

### Über den Auftraggeber

David ist **kein Programmierer**. Deshalb:

- Erkläre in einfachem Deutsch, was du gebaut hast und wie er es ausprobiert (konkrete Klick-Schritte).
- Keine Fachbegriffe ohne kurze Erklärung.
- Frag nach, wenn eine Anforderung mehrdeutig ist, statt zu raten.

---

## 2. Arbeitsregeln

1. **Eine Etappe pro Sitzung** (oder ein klar abgegrenzter Teil davon). Siehe Abschnitt 8.
2. **Erst planen, dann bauen:** Beschreibe vor dem Programmieren kurz, was du vorhast, welche Dateien entstehen und wie man es testet. Warte auf Davids OK.
3. **Nichts außerhalb der aktuellen Etappe bauen.** Neue Wünsche kommen in `docs/IDEEN.md` und werden einer Etappe zugeordnet.
4. **Fertig heißt:** Tests grün, Lint sauber, `npm run dev` startet Pathwerk ohne Fehler, David hat es ausprobiert. Siehe „Definition of Done“.
5. **Commits:** ein Commit pro abgeschlossenem Schritt, Nachricht auf Deutsch, z. B. `Etappe 1: Medien-Import mit automatischer Benennung`.
6. **Status pflegen:** Am Ende jeder Sitzung den Abschnitt 11 „Aktueller Stand“ in dieser Datei aktualisieren.
7. **Keine Abkürzungen bei den Grundregeln** (Abschnitt 4). Wenn eine Regel im Weg steht: ansprechen, nicht umgehen.

---

## 3. Technik

| Bereich | Wahl |
| --- | --- |
| Sprache | TypeScript (strict) |
| Desktop | Electron |
| Oberfläche | React |
| Build | Vite (electron-vite) |
| Paketverwaltung | npm Workspaces (Monorepo) |
| Zustand | Zustand + Immer |
| Node-Editor | React Flow (@xyflow/react) |
| Seiten-Editor | Eigene Zeichenfläche (DOM-basiert, kein Canvas-Zwang) |
| Bilder umwandeln | sharp |
| Video/Audio umwandeln | FFmpeg (LGPL-Build, mitgeliefert) |
| Übersetzung Oberfläche | i18next (DE, EN, ES) |
| Tests | Vitest (Logik), Playwright (Oberfläche / Electron) |
| Code-Stil | ESLint + Prettier |
| Paketierung | electron-builder (Windows + macOS) |
| CI | GitHub Actions (Tests; später Mac-Build) |

**Code-Konventionen**

- Bezeichner im Code auf **Englisch** (`page`, `variable`, `asset`), alle sichtbaren Texte über i18n-Schlüssel in **Deutsch, Englisch, Spanisch**.
- Keine harten Texte in Komponenten. Neuer Text = neuer Schlüssel in allen drei Sprachdateien (Englisch/Spanisch dürfen vorerst ein `TODO`-Präfix tragen).
- Kommentare kurz, auf Deutsch oder Englisch – einheitlich pro Datei.
- Keine neuen Abhängigkeiten ohne kurze Begründung im Plan der Sitzung.

---

## 4. Architektur-Grundregeln (verbindlich ab Etappe 0)

1. **Drei Pakete in einem Repo**
   - `packages/core` – Datenmodell, Formelsprache, Spiellogik. **Keine** Oberfläche, kein Electron. Vollständig mit Vitest testbar.
   - `packages/player` – spielt ein Projekt ab (läuft im Browser, in der Vorschau und im Export).
   - `apps/editor` – die Pathwerk-Oberfläche (Electron + React).
   Editor-Vorschau und Export nutzen **denselben** Player.
2. **Feste IDs statt Namen:** Jede Seite, jedes Element, jede Variable, Figur, Regel, Tabelle und Mediendatei hat eine unveränderliche ID (z. B. `nanoid`). Verweise zeigen immer auf IDs.
3. **Medien nur über IDs:** Seiten kennen keine Dateipfade. Nur die Medienverwaltung löst ID → Pfad auf.
4. **Projekt = Ordner mit vielen kleinen JSON-Dateien** (eine pro Seite, Figur, Tabelle, Regel …), siehe Abschnitt 5.
5. **Versioniertes Speicherformat:** Jede Datei hat `formatVersion`. Migrationen in `core/migrations`, automatisch beim Öffnen.
6. **Alle Änderungen als Befehle (Command Pattern):** Jede Bearbeitung ist ein Befehl mit `do`/`undo`. Rückgängig/Wiederholen funktionieren überall.
7. **Eine Formelsprache für alles:** Bedingungen, Berechnungen, Wert-Anzeigen, Regeln. Excel-ähnlich, z. B. `geld >= preis`, `kamera.foto + skill.posen * 2`, Text mit `{geld}`. Eigener Parser, **kein `eval`**, Fehlermeldungen in allen drei Sprachen, Autovervollständigung im Editor.
8. **Jeder Text ist übersetzbar:** Texte in Spielen werden als `{ de: "...", en: "...", es: "..." }` gespeichert, nie als einfacher String.
9. **Feste Arbeitsfläche:** Seiten werden auf 1920 × 1080 (quer) bzw. 1080 × 1920 (hoch) gestaltet; der Player skaliert. Elemente können an Rändern verankert werden. Pro Seite optional eine zweite Anordnung für das andere Format.
10. **Bausteine als Erweiterungen:** Element-Arten, Logik-Knoten, Aktionen und Auslöser werden über ein Register (`registry`) eingehängt. Neue Bausteine ohne Umbau des Kerns.

**Sicherheit:** Projekte mit Code-Baustein öffnet Pathwerk nur nach Warnung; Code-Bausteine laufen abgeschirmt (Web Worker / Sandbox, kein Dateizugriff).

**Testprojekt:** `examples/ausloeser-mini/` – eine kleine Version des Fotografen-Spiels. Ab Etappe 4 wird es bei jedem Testlauf automatisch durchgespielt.

---

## 5. Projektformat (Dateien eines Spiels)

```
MeinSpiel/
├── projekt.json            # Name, formatVersion, Sprachen, Startseite, Format, Einstellungen
├── seiten/<id>.json        # eine Datei pro Seite (Elemente, Hintergrund, Musik-Einstellung)
├── knoten/<id>.json        # Logik-Knoten und Verbindungen
├── variablen.json
├── tabellen/<id>.json      # Datentabellen (z. B. Kameras, Aufträge)
├── figuren/<id>.json       # Figuren-Editor
├── erfolge.json
├── regeln/<id>.json        # globale Regeln
├── medien.json             # Medien-Register: id, Datei, Kategorie, Originalname, Hash, Lizenz
├── medien/
│   ├── bilder/<kategorie>/
│   ├── sounds/<kategorie>/
│   ├── musik/
│   ├── videos/<kategorie>/
│   └── _originale/         # optional
└── .backups/               # automatische Sicherungen
```

---

## 6. Funktionsumfang (Überblick)

**Seiten-Elemente:** Bild, Video (mit Ton), Text, Wert-Anzeige (`Konto: {geld} €`), Button, Eingabefeld, Schieberegler, Schalter, Auswahlliste, Fortschrittsbalken, Wiederholer (Liste aus Datentabelle), Dialogbox, Speicherplatz-Liste, Erfolgsliste, Tutorial-Hinweis.
Jedes Element: Position, Größe, Stil, Animation, **Sichtbarkeits-Bedingung**.

**Button:** Bedingung (sonst ausgegraut mit Hinweis), Aktionen (Werte ändern, Inventar, Erfolg freischalten, Musik steuern …), Sound, Animation, Übergang, Ziel über Anker.

**Logik-Knoten:** Bedingung (Ja/Nein), Zufall (%), Werte ändern, Berechnen, Sound, Video abspielen, Dialog, Warten, Zurück zur vorherigen Seite, Code (Profi, ausgeblendet).

**Globale Regeln:** Auslöser (Wert ändert sich, Seite betreten, Spielstart) + Bedingung + Aktionen; einmalig oder jedes Mal. Beispiel: „Wenn `tag` sich ändert und `tag % 7 == 0`: `geld -= 300`, Meldung zeigen.“

**Variablen & Datentabellen:** Zahl, Text, Ja/Nein, Liste (mit Start-, Min-, Max-Wert); Tabellen wie in Excel.

**Figuren & Dialoge:** Figuren-Editor (Name, Farbe, Portraits je Stimmung, Stimmgeräusch, eigene Werte). Figur aus der Liste auf die Seite ziehen → Dialogbox; **X oben rechts** entfernt sie. Mehrere Zeilen, Antworten als Buttons mit Ankern, Dialog-Knoten.

**Erfolge:** Name, Beschreibung, Icon, Punkte, versteckt; Freischalten per Aktion oder Bedingung; Einblendung mit Sound; getrennt von Spielständen gespeichert.

**Menüs:** Hauptmenü, Pause, Speichern/Laden, Einstellungen, Erfolge – alles frei gestaltbare Seiten mit Vorlagen, inkl. **18+-Startseite**.

**System-Variablen (Einstellungsmenü):** `lautstaerke_gesamt`, `lautstaerke_musik`, `lautstaerke_effekte`, `lautstaerke_stimme`, `lautstaerke_video`, `vollbild`, `sprache`, `textgeschwindigkeit`, `untertitel`, `tutorials`.

**Musik & Ton:**
- Musik läuft über Seitenwechsel weiter; Seite/Bereich/Playlist/Ereignis steuert sie.
- Pro Sound/Video/Stimme: Musik **weiterspielen**, **absenken** oder **pausieren** (danach an gleicher Stelle weiter).
- Fading: Ein-/Ausblenden, Crossfade, weiches Absenken – Dauer einstellbar.
- **Standard-Klicksound** einmal in den Projekteinstellungen; Buttons können ihn überschreiben; Klicksounds beeinflussen die Musik **nie**.
- Spielstände merken Titel und Position der Musik.

**Medien & Konverter:**
- Import kopiert, benennt (`kategorie_name_01.jpg`, klein, ä→ae, Leerzeichen→_), sortiert und erkennt Duplikate (Hash). Original bleibt unberührt; Originalname wird gespeichert.
- Umbenennen/Verschieben passt alle Verweise an (dank IDs automatisch).
- Automatische Umwandlung: Bilder ohne Transparenz → JPEG (≈85 %, max. 2560 px); PNG mit Transparenz bleibt PNG/WebP; Videos → MP4 (H.264 + AAC, max. 1080p); Audio → MP3. Im Hintergrund mit Fortschritt.
- Bild-Gruppen mit Stufen/Varianten (z. B. 4 Qualitätsstufen × 2 Varianten).
- Untertitel pro Sprache (eintippen oder SRT/VTT importieren).
- Mitgelieferte Basis-Bibliothek (Sounds, Musik, Icons) – nur selbst erstellt oder CC0, mit Lizenzliste.

**Abhängigkeiten & Prüfung:** Variablen-Übersicht (wo gelesen/geschrieben), Hervorhebung im Node-Editor, Prüfung vor Test/Export (Buttons ohne Ziel, unerreichbare Seiten, fehlende Medien, kaputte Formeln), Debug-Modus mit Live-Werten.

**Handbücher & Tutorials:** PDF-Export (Spieler-Handbuch, Entwickler-Dokumentation) über Electron `printToPDF`; Tutorial-Baustein für Spiele; geführte Tour und Lernprojekte für Pathwerk.

**Export:** Web (ZIP mit `index.html`), Windows (.exe), macOS (.app/.dmg). Handy: Hoch- und Querformat, Touch, „Tippen zum Starten“ (wegen Ton-Autoplay). Spielstände: mehrere Plätze + Auto-Speichern. Beim Export wählt der Entwickler, was mit alten Spielständen passiert.

**Backups:** letzte 20 Stände + einer pro Tag, Wiederherstellen mit einem Klick.

---

## 7. Design

- Standard: **dunkel**, hell umschaltbar. Auswahl/Fokus/aktive Verbindungen: **dunkles Orange `#C25A12`**.
- Dunkel: Hintergrund `#16171A`, Flächen `#202227`, Text `#E8E6E3`.
- Hell: Hintergrund `#F4F4F2`, Flächen `#FFFFFF`, Text `#1D1D1F`.
- Farben nur über Design-Tokens (CSS-Variablen), nie hart im Code.
- Layout: oben Werkzeugleiste (Rückgängig, Speichern, ▶ Testen, Prüfen, Exportieren), links Seitenliste, Mitte Seiten-/Node-Editor (umschaltbar oder nebeneinander), rechts Eigenschaften, unten Reiter Medien/Variablen/Tabellen.
- Tastenkürzel wie in PowerPoint, Raster/Hilfslinien, Zoom per Mausrad, Auto-Speichern alle 2 Minuten.

---

## 8. Etappen

Die nächste Etappe beginnt erst, wenn die vorherige fertig und von David getestet ist.

| Etappe | Inhalt | Fertig, wenn … |
| --- | --- | --- |
| 0 · Grundgerüst | Monorepo (core/player/editor), Electron + React + TS, Vite, ESLint/Prettier, Vitest, Playwright, i18n DE/EN/ES, Design-Tokens dunkel/hell, GitHub Actions, CLAUDE.md, `docs/IDEEN.md` | Pathwerk startet als Fenster im dunklen Design, Sprache und Design umschaltbar, Tests laufen |
| 1 · Projekte & Medien | Projekt anlegen/öffnen/speichern, Projektformat + Migration, Befehlssystem (Rückgängig), Medien-Import mit Benennung + Konverter, Backups | Bilder, Sounds, Videos landen sauber benannt und umgewandelt im Projektordner |
| 2 · Seiten-Editor | Seiten, Bild, Text, Button, Video, Ebenen, Raster, Eigenschaften-Leiste, feste Arbeitsfläche | Seiten lassen sich wie in PowerPoint gestalten |
| 3 · Node-Editor & Player | Seiten als Knoten, Buttons als Anker, Verbindungen, Player, ▶ Testen | Eine Klick-Geschichte ist spielbar |
| 4 · Werte & Bedingungen | Formelsprache, Variablen, Bedingungen/Aktionen an Buttons, Wert-Anzeigen, Logik-Knoten, globale Regeln, Abhängigkeits-Übersicht, Debug-Modus | Geld, Ruf, Preise und „Miete alle 7 Tage“ funktionieren |
| 5 · Ton, Video & Effekte | Musik-Steuerung (Bereiche, Ereignisse, Absenken, Pausieren, Überblenden), Klicksound, Sounds, Videos mit Ton, Animationen, Übergänge, Einstellungsmenü + System-Variablen, Untertitel | Das Spiel klingt und bewegt sich, Lautstärken einstellbar |
| 6 · Daten & Systeme | Datentabellen, Wiederholer, Inventar, Zufall, Berechnen, Bild-Stufen, Figuren-Editor, Dialoge, Erfolge, Tutorial-Baustein, Code-Baustein | Shop, Inventar, Dialoge und Erfolge ohne Code baubar |
| **Prüfstein** | „Auslöser“ komplett in Pathwerk nachbauen, Lücken schließen | Spiel läuft ohne eine Zeile Code |
| 7 · Export | Web, .exe, Mac, Handy-Layout, Spielstände, Menü-Vorlagen, Update-Optionen, PDF-Handbücher | Spiel läuft im Browser, auf dem Handy, als .exe und .app |
| 8 · Feinschliff | Vorlagen inkl. 18+-Startseite, Basis-Bibliothek, geführte Tour, Lernprojekte, Installer, vollständige Übersetzung EN/ES, mehrsprachige Spiele | Jemand ohne Vorwissen baut ein kleines Spiel |

---

## 9. Definition of Done (jede Etappe)

- [ ] `npm run lint` und `npm run typecheck` ohne Fehler
- [ ] `npm test` grün; neue Logik in `core` hat Tests
- [ ] `npm run dev` startet Pathwerk ohne Fehler in der Konsole
- [ ] Neue Texte in DE, EN und ES vorhanden (EN/ES dürfen `TODO:` tragen)
- [ ] Projektformat geändert? → `formatVersion` erhöht + Migration + Test
- [ ] Kurze Anleitung für David: „So probierst du es aus“ (Klick-Schritte)
- [ ] Abschnitt 11 „Aktueller Stand“ aktualisiert
- [ ] Commit(s) mit deutscher Nachricht

---

## 10. Ideen für später (nicht ohne Absprache bauen)

- Steam-Export inkl. Steam-Erfolge
- Cloud-Spielstände (PC ↔ Handy)
- Zusammenarbeit mehrerer Personen an einem Projekt
- KI im Editor (Bilder erzeugen, Texte übersetzen)
- Spieler-Statistik für Entwickler
- Code-Signing (Windows) und Notarisierung (macOS) – vor einem Verkauf
- Markenprüfung „Pathwerk“ (DPMA, EUIPO) – vor einem Verkauf

Weitere Ideen gehören in `docs/IDEEN.md`.

---

## 11. Aktueller Stand

- **Etappe:** 0 – von David auf Windows getestet und bestätigt (15.12.2026). **1a (Projekte) – umgesetzt, wartet auf Test durch David.**
- **Zuletzt erledigt (1a):**
  - Kern: Projektmodell `projekt.json` (`Project`, `createProject`, `validateProject`), feste Ordnerstruktur, Arbeitsflächen-Größen, Befehlssystem `CommandHistory` mit Rückgängig/Wiederholen und „ungespeichert“-Erkennung, Projekt-Befehle (Name, Format, Hauptsprache, Sprachen), Migrations-Gerüst `migrateFile` (noch keine Migrationen, `FORMAT_VERSION` = 1), Sicherungs-Regeln (20 letzte + letzter Stand je Tag für 30 Tage), sichere Ordner-/Dateinamen (ä → ae).
  - Electron: `main/project-store.ts` (anlegen, öffnen, speichern mit Sicherung vorher, Wiederherstellen, freier Speicherplatz), `main/app-state.ts` (zuletzt genutzter Ordner, Liste „Zuletzt geöffnet“ in `userData/pathwerk-zustand.json`), IPC + Preload-API, Nachfrage beim Schließen mit ungespeicherten Änderungen.
  - Oberfläche: Startseite mit „Neues Projekt“, „Projekt öffnen“, „Zuletzt geöffnet“; Dialog „Neues Projekt“ (Speicherort wird beim ersten Mal immer erfragt, danach zuletzt genutzter Ordner als Vorschlag, freier Speicher + Warnung unter 5 GB); Editor-Grundlayout (Werkzeugleiste, Seitenliste, Arbeitsfläche, Eigenschaften, Reiter unten); Strg+Z/Y/S; Auto-Speichern alle 2 Minuten; Sicherungen-Dialog.
  - Tests: 56 Vitest-Tests, 6 Playwright-Tests (Ordner-Dialog im Test über `PATHWERK_E2E_FOLDER` übersprungen, eigener Datenordner über `PATHWERK_USER_DATA`).
- **Nächster Schritt:** David testet 1a (siehe Anleitung im Chat), danach Etappe 1b (Medien-Import mit Benennung, Duplikat-Erkennung, Konverter mit sharp/FFmpeg).
- **Entscheidungen:** Auto-Speichern alle 2 Minuten. Kein fester Standard-Speicherort. Projektordner behält Groß-/Kleinschreibung und Leerzeichen, Umlaute werden ersetzt („Auslöser Mini“ → `Ausloeser Mini`). Tägliche Sicherungen werden 30 Tage aufbewahrt (Vorschlag, kann David ändern). Sicherungen enthalten nur die JSON-Dateien, keine Medien.
- **Offene Punkte:** Electron lädt sein Programm über das `postinstall`-Skript (`install-electron`) bei `npm install` herunter (ca. 100 MB). Windows-Hinweis: In PowerShell ggf. einmalig `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, sonst Eingabeaufforderung (cmd) nutzen. Englische/spanische Texte sind übersetzt, aber noch nicht muttersprachlich geprüft.
