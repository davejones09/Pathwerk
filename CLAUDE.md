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

- **Etappe:** 0, 1, 2 und 3 – von David getestet und bestätigt (15.12.2026). **4 – Plan von David freigegeben (15.12.2026), alle Teile 4a–4g und das Testspiel fertig (16.12.2026) – von David getestet und bestätigt (16.12.2026, mit eigenem Testspiel).** **Zusatz-Etappe 4½ (Vorlagen & Stile): Plan von David freigegeben und gebaut (16.12.2026) – von David getestet und bestätigt (16.12.2026).** **Etappe 5 – Plan von David freigegeben (16.12.2026)**, Teile 5a–5g nacheinander, nach jedem Teil kurze Meldung. Stand: **5a–5g fertig (16.12.2026) – Etappe 5 komplett, wartet auf Davids Test** (David: „erst weiterbauen, dann testen“). Entscheidungen Etappe 4: Formeln deutsch + englisch, Zahlen nach Spielsprache formatiert. Entscheidungen: Farbbibliotheken wahlweise „nur dieses Projekt“ (in `farben.json`) oder „alle Projekte“ (Editor-Einstellung); ▶ Testen läuft im eigenen Fenster.
- **1a – Projekte:**
  - Kern: `projekt.json` (`Project`, `createProject`, `validateProject`), feste Ordnerstruktur, Arbeitsflächen-Größen, `CommandHistory` (Rückgängig/Wiederholen, „ungespeichert“-Erkennung), Projekt-Befehle, Migrations-Gerüst `migrateFile` (`FORMAT_VERSION` = 1), Sicherungs-Regeln (20 letzte + letzter Stand je Tag für 30 Tage), sichere Namen (ä → ae).
  - Electron: `main/project-store.ts`, `main/app-state.ts` (letzter Ordner, „Zuletzt geöffnet“), IPC + Preload, Nachfrage beim Schließen.
  - Oberfläche: Startseite, Dialog „Neues Projekt“ (Speicherort immer erfragt, freier Speicher, Warnung < 5 GB), Editor-Grundlayout, Strg+Z/Y/S, Auto-Speichern alle 2 Minuten, Sicherungen-Dialog.
- **1b – Medien:**
  - Kern: `media.ts` (Register `medien.json`, Benennung `kategorie_name_01.ext`, Ordner je Art, Umwandlungs-Regeln `planImage`/`planVideo`/`planAudio`), `project-data.ts` (`ProjectData` = Projekt + Medien; Befehle `addAsset`, `renameAsset` inkl. Sound ↔ Musik, `setAssetLicense`, `removeAsset`; `onProject` für Projekt-Befehle).
  - Electron: `converter.ts` (sharp für Bilder; FFmpeg für Ton/Video, wählt H.264-Umwandler automatisch: libopenh264 → h264_mf → h264_videotoolbox → libx264), `media-import.ts` (SHA-256 gegen Doppelte, Zwischenablage `medien/_import/`, optional `medien/_originale/`), `media-files.ts` (Ist-Orte in `medien/.orte.json`; beim Speichern werden Dateien umbenannt/verschoben, Gelöschtes kommt nach `medien/_geloescht/` – so funktionieren Rückgängig und Sicherungen auch für Dateien), `media-ipc.ts` (Warteschlange mit Fortschritt, Vorschau über eigenes Schema `pwmedia://`, nur für geöffnete Projekte).
  - FFmpeg: `scripts/ffmpeg-holen.mjs` lädt bei `npm install` (oder `npm run ffmpeg`) den LGPL-Build von github.com/FFmpeg-Builds nach `apps/editor/resources/ffmpeg/` (Windows/Linux; nicht in Git). Mac: vorerst `brew install ffmpeg`.
  - Oberfläche: Reiter „Medien“ (Filter, Suche, Raster mit Vorschau, Ziehen & Ablegen, Fortschritt), Import-Dialog (Art, Kategorie, Originale behalten), Medien-Eigenschaften rechts (Name, Kategorie, Sound/Musik, Lizenz, Infos, Löschen).
  - Neue Abhängigkeit: `sharp` (Bilder umwandeln, war im Technik-Plan vorgesehen).
- **2a – Seiten-Editor:**
  - Kern: `elements.ts` (Element-Register nach Grundregel 10, eingebaute Arten `image` und `text`, 12 mitgelieferte OFL-Schriften), `pages.ts` (Seite = `seiten/<id>.json`, Hintergrund, Ordner, Feld `alternateLayout` für Etappe 7 vorbereitet), `page-commands.ts` (Seiten anlegen/ändern/löschen/verschieben, Elemente einfügen/ändern/löschen/ordnen). Dateiversionen jetzt je Dateiart (`FORMAT_VERSIONS`): projekt.json = 2 (neu: `pageOrder`, Migration 1 → 2), medien.json = 1, Seiten = 1 (seit 2b: 2).
  - Player: zeichnet Seiten mit React (`PageView`, `ElementView`, Renderer-Register) – Editor und später das Spiel nutzen denselben Code. Schriften über `@pathwerk/player/fonts` (Pakete `@fontsource/*`).
  - Editor: Arbeitsfläche (`canvas/Canvas.tsx`: Zoom mit Mausrad, Verschieben mit Leertaste/mittlerer Maustaste, Auswahlrahmen, Verschieben, Größe ändern inkl. gedrehter Elemente, Drehen, Hilfslinien, Raster, Pfeiltasten, Strg+C/X/V/D/A, Entf, Ebenen-Kürzel), Text direkt auf der Seite schreiben, Bilder aus dem Medien-Reiter auf die Seite ziehen, Seitenliste mit Vorschaubildern und Ordnern, Ebenenliste (Reihenfolge ziehen, ausblenden, sperren), Eigenschaften je Element-Art (Inspektor-Register), Seiten-Eigenschaften (Hintergrund), Reiter „Projekt“ rechts.
  - Neue Abhängigkeiten: `react` im Player (Seiten zeichnen), `@fontsource/*` (12 freie Schriften).
- **2b – Button, Video, Anordnen:**
  - Kern: Element-Arten `button` (Beschriftung je Sprache, Schrift, Rahmen, Rundung, Schatten, Aussehen je Zustand `normal`/`hover`/`pressed`/`disabled` mit `resolveButtonLook`, Bild als Button) und `video` (Autostart, Wiederholen, Stumm, Abspiel-Leiste, Darstellung). Jedes Element hat jetzt `anchor` (start/center/end/stretch je Richtung) und `groupId` → Seitenformat 2 mit Migration 1 → 2 (`PAGE_MIGRATIONS`). `arrange.ts`: Ausrichten (an Seite bzw. Auswahl, berücksichtigt Drehung), Verteilen (ab 3), `anchoredFrame`/`extraSpace` (Verankerung beim Füllen anderer Bildschirmformate), `expandToGroups`.
  - Player: Button mit echten Maus-Zuständen im Spiel (`onButtonClick` für Etappe 3), Video, `PageView` mit `screen` (füllt Bildschirm, verankerte Elemente rücken an die Ränder), `pageLayout`.
  - Editor: Werkzeuge Button/Video, Menü „Anordnen“ (Ausrichten, Verteilen, Ebenen), Gruppieren/Lösen (Strg+G / Strg+Umschalt+G; Klick wählt ganze Gruppe, Alt+Klick einzeln), Verankerungs-Feld (3 × 3 + Mitziehen, auch für Mehrfachauswahl), Button-Inspektor mit Zustands-Vorschau auf der Arbeitsfläche, Video-Inspektor, Videos aus dem Medien-Reiter auf die Seite ziehen, neue Elemente rücken bei belegtem Platz 40 px weiter, Vorschau (Knopf oder F5; Bildschirmformate 16:9 … Handy hoch; Pfeiltasten blättern Seiten; Button-Klick zeigt Hinweis).
- **Nach Davids erstem Test von Etappe 2 (15.12.2026):**
  - Fehler behoben: Vorschaubildchen in der Seitenliste spielten Videos mit Ton ab (Dauerton). Neuer Render-Modus `thumbnail` (still), Videos außerhalb des Spiels immer stumm und angehalten.
  - Im Spiel kein Herunterladen: Abspiel-Leiste mit `controlsList="nodownload …"`, kein Bild-im-Bild, kein Rechtsklick-Menü auf der Seite. (Im Web-Export lässt sich Kopieren nie ganz verhindern → IDEEN.md, Etappe 7.)
  - Verankerung verständlicher: orange Ankerlinien auf der Arbeitsfläche, Knöpfe „Auf Breitbild/4:3 ansehen“ öffnen die Vorschau im passenden Format.
  - Springen in der Zeitleiste von Videos: Vorschau-Schema `pwmedia://` beantwortet jetzt Bereichsanfragen (`main/media-response.ts`, HTTP 206).
  - „?“-Erklärungen an allen Einstellungen (`components/Help.tsx`, Texte unter `help.*` in DE/EN/ES), Erklär-Tooltips an der Werkzeugleiste. Regel ab jetzt: **Neue Einstellungen bekommen immer ein „?“ mit Erklärung.**
- **Tests:** 254 Vitest-Tests, 51 Playwright-Tests (Personen, Orte & Objekte). Logo, Version, Zeit-Prüfung: 245 / 47. Eckrundung: 244 / 47. Werte ändern mit Einträgen: 242 / 47. Etappe 5g: 237 / 46. Etappe 5f: 234 / 46. Etappe 5e: 231 / 45. Etappe 5d: 228 / 44. Etappe 5c: 222 / 43. Etappe 5b: 218 / 42. Etappe 5a: 214 / 41. Etappe 4½: 210 / 38. Etappe 4 komplett inkl. Testspiel: 196 / 36. Etappe 4f: 193 / 36. Nach Rückmeldung 16.12.: 191 / 35. Etappe 4e: 190 / 35. Nach Test-Durchlauf 16.12.: 183 / 34. Etappe 4d: 182 / 34. Nach Davids Rückmeldung zu 4g: 173 / 32. Etappe 4g: 171 / 29. Etappe 4c: 160 / 26. Etappe 4b: 157 / 25. Nach Davids Rückmeldung zu 3: 137 Vitest-Tests, 23 Playwright-Tests. Stand Etappe 3: 133 Vitest-Tests, 19 Playwright-Tests. Nach Davids Rückmeldung zu 2: 119 Vitest-Tests, 15 Playwright-Tests. Stand 2b: 114 Vitest-Tests, 14 Playwright-Tests. Stand 2a: 103 Vitest-Tests, 13 Playwright-Tests. Davor: 77 Vitest-Tests (inkl. echter Umwandlung PNG → JPEG, WAV → MP3, AVI → MP4 1080p), 9 Playwright-Tests. Test-Abkürzungen: `PATHWERK_E2E_FOLDER`, `PATHWERK_E2E_FILES`, `PATHWERK_USER_DATA`.
- **3.0 – Farben:**
  - Kern: `colors.ts` (Farben `#rrggbb` oder `#rrggbbaa`, `withAlpha`/`alphaOf`/`baseColor`, Farbbibliotheken mit Befehlen, Datei `farben.json` mit Format 1).
  - Editor: neues Farbfeld `components/ColorField.tsx` – Deckkraft in % nur für Hintergrund-Farben (Text-Hintergrund, Button-Farben je Zustand, Rahmen), Reihe „Zuletzt benutzt“ (10 Farben, `store/colors.ts`, gilt für alle Projekte), Knopf ▦ öffnet die Bibliotheken. Verwaltung rechts im Reiter „Projekt“ (`screens/ColorLibraries.tsx`), je Bibliothek wählbar: „Nur dieses Projekt“ (`farben.json`) oder „Alle Projekte“ (Editor-Einstellung). `components/Popover.tsx` für Aufklapp-Fenster.
- **3a – Ablauf (Node-Editor):**
  - Kern: `flow.ts` – Button-Ziel `props.target` (Seitenformat 3, Migration 2 → 3), `setButtonTarget`, `setStartPage`, Knoten-Positionen in `ablauf.json` (`moveFlowNodes`, `layoutPositions` ordnet neue Seiten automatisch im Raster an), `checkFlow` (keine Seiten, keine Startseite, Button ohne Ziel, Ziel gelöscht, unerreichbare Seite). Die erste neue Seite wird automatisch Startseite. `project-defaults.ts` (`emptyProjectData`).
  - Editor: `flow/FlowEditor.tsx` mit `@xyflow/react` (neue Abhängigkeit). Mitte umschaltbar Seite / Ablauf / Beides (gemerkt). Seiten-Knoten mit Vorschaubild, je Button ein Anker rechts (rot = kein Ziel), „Spielstart“-Knoten. Verbinden durch Ziehen (Loslassen irgendwo auf der Zielseite reicht), Pfeilspitze umhängen, Verbindung anklicken + Entf löscht, Knoten verschieben – alles rückgängig machbar. Klick wählt Seite, Doppelklick öffnet sie. Feld „Ziel“ (mit „?“) im Button-Inspektor. Tastenkürzel der Arbeitsfläche wirken nur, wenn sie zuletzt angeklickt wurde (`activeArea`).
- **3b – Testen & Prüfen:**
  - Player: `GameView` (spielt ab, Klick auf Button → Zielseite). Kern: `startGame`, `followButton`, `goBack`.
  - Electron: `main/test-window.ts` – eigenes Fenster (Renderer mit `#test`), bekommt den ungespeicherten Stand und jede weitere Änderung live (`test:update`). Schließt mit dem Editor.
  - Oberfläche: ▶ Testen (ab Spielstart, Strg+F5) mit Pfeil-Menü „Ab dieser Seite“ (Strg+Umschalt+F5); Test-Fenster mit Zurück, Neustart, Seitenname, Vollbild (F11), Beenden (Esc); Hinweis bei Buttons ohne Ziel. „Prüfen“ zeigt eine Liste (⛔ verhindert Testen, ⚠ Hinweis), Klick springt zur Stelle.
- **Nach Davids erstem Test von Etappe 3 (15.12.2026):**
  - „?“ ist kein `<button>` mehr (sonst löste ein Klick irgendwo auf die Feldzeile das „?“ aus). Farbfelder (Text-Hintergrund, Schriftfarbe) in voller Breite, Deckkraft als „% Deckkraft“ direkt an der Zahl.
  - **Texte wachsen mit** (`TextProps.autoHeight`, Standard an): im Spiel `height: auto`, im Editor misst die Arbeitsfläche die echte Höhe und hängt die Anpassung per `CommandHistory.amend` an den letzten Schritt (ein Strg+Z nimmt Text und Höhe zurück). Nur Griffe links/rechts; „Senkrecht“ nur bei fester Höhe.
  - **Lange Seiten** (`Page.height`, `pageSize`, max. 10 800 px): Seiten-Eigenschaft „Seitenhöhe“ mit „+ 1 Bildschirm“. Editor zeigt die ganze Seite (orange Linien = Bildschirm-Ende, Einpassen beginnt oben, Bildlaufleiste rechts an der Arbeitsfläche, Umschalt + Mausrad oder Bild↑/Bild↓ schiebt hoch/runter). Spiel, Test und Vorschau scrollen im selben Maßstab wie normale Seiten (`pageLayout(…, page)`). Videos mit Autostart starten erst, wenn sie zur Hälfte sichtbar sind, und pausieren beim Wegscrollen (IntersectionObserver).
  - Seitenformat 4 (Migration 3 → 4: `height: null`, Texte `autoHeight: true`).
- **4a – Formelsprache** (`core/formula/`): `lexer.ts` (Zahlen, Texte in "…"/'…'/„…“, Namen mit Punkt, `;` = `,`), `parser.ts` (Baum `FormulaNode`, Vorrang wie Excel, `und/oder/nicht` + `and/or/not`, `wahr/falsch/ja/nein`, `=` = Vergleich; `parseAssignment` für Aktionen `= += -= *= /=`; `namesIn`), `evaluate.ts` (kein `eval`; Funktions-Register `registerFunction`: min, max, summe, abs, runden, abrunden, aufrunden, begrenzen, länge, enthält, text, zahl + englische Namen; `wenn/if` rechnet nur den nötigen Zweig; Texte + Listen; „Meintest du …?“ mit Tippfehler-Abstand), `errors.ts` (Fehlerarten mit Stelle, Meldungen DE/EN/ES), `template.ts` (`{geld}`, `{geld:2}`, `{{`; `formatValue` nach Spielsprache; `renameInFormula`/`renameInTemplate`), `index.ts` (`checkFormula`, `evaluateCondition`, `computeAssignment`, `formulaUsage`, `completionsAt`, `isValidName`).
- **4b – Variablen:** `core/variables.ts` (Datei `variablen.json` Format 1; Zahl/Text/Ja-Nein/Liste, Startwert, Min/Max, Notiz; `fitValue`; Befehle `addVariable`/`updateVariable`/`removeVariable` – Umbenennen schreibt alle Formeln im Projekt um, Rückgängig stellt sie exakt wieder her; `mapProjectFormulas` über `mapFormulas` je Element-Art + `registerFormulaWalker` für spätere Regeln/Knoten; `registerSystemValues` für Kalender-Werte; `gameEnvironment`, `applyAction`). `GameState.values`. Player: `RenderContext.env`, `displayText` füllt `{…}` in Texten und Button-Beschriftungen nur im Spiel. Editor: Reiter „Variablen“ (`screens/VariablesPanel.tsx`), Test-Fenster behält Werte bei Live-Änderungen.
- **4c – Bedingungen & Aktionen:** `core/actions.ts` (Aktions-Register `registerActionType`; eingebaut `change` = Formel wie `geld -= 800`, `message` = Meldung mit `{…}`; `runActions` überspringt kaputte Aktionen). Jedes Element hat `visibleIf`; Buttons `enabledIf`, `whenDisabled` (`grey`/`hide`), `disabledHint`, `actions` → Seitenformat 5 (Migration 4 → 5). `flow.ts`: `followButton` (gesperrt → Hinweis als Meldung; sonst Aktionen, dann Ziel; ohne Ziel bleibt man auf der Seite), `isElementVisible`, `isButtonEnabled`, `GameState.messages` + `dismissMessage`; Prüfen meldet Buttons ohne Ziel nur, wenn sie auch keine Aktionen haben. Player: unsichtbare Elemente fehlen im Spiel, gesperrte Buttons im Aussehen „Gesperrt“ mit `aria-disabled`, Meldungskasten mit OK (`GameView`). Editor: `components/FormulaField.tsx` (Prüfung beim Tippen, Vorschläge mit Pfeiltasten/Enter/Tab), `components/ActionsEditor.tsx` (Register `registerActionEditor`, Reihenfolge ↑↓), „Sichtbar nur wenn“ an jedem Element, Button-Abschnitt „Klickbar nur wenn / Wenn nicht erfüllt / Hinweis / Aktionen“; Ablauf zeigt Buttons mit Aktionen ohne Ziel gestrichelt statt rot.
- **4g – Spielzeit & Kalender:** `core/calendar.ts` – eine Datei `kalender.json` (Format 1) mit Einstellungen **und** wiederkehrenden Ereignissen (statt getrennter `ereignisse.json`). Einstellungen: an/aus, Zeiteinheit `days`/`dayparts` (frei benannte Tageszeiten je Sprache, Start-Tageszeit)/`clock` (Startuhrzeit, Tagesbeginn), Kalender `real` (Startdatum, Schaltjahre) oder `simple` (Tage/Monat, Monate/Jahr, Wochentag des Starts). Zeit im Spielstand unter `$day`/`$slot`. Aktion `time` (nächster Tag / weiter um n Minuten·Stunden·Tageszeiten·Tage·Wochen / bis zur nächsten Tageszeit bzw. Uhrzeit). Ereignisse: täglich, Wochentage, alle n Tage/Wochen ab Spieltag, Tag im Monat (zu kurz → letzter Tag), Datum im Jahr, einmalig; optional Uhrzeit/Tageszeit, ab/bis Spieltag; Aktionen + „danach zur Seite“ (`ActionRuntime.goto`); feuern beim Vorspulen über den Zeitpunkt (von, bis], in Reihenfolge, max. 10 Jahre pro Sprung, Verschachtelung max. 5. Fertige Werte (deutsch + englisch): `tag/day`, `tag_im_monat`, `wochentag`, `wochentag_nr`, `woche` (zählt montags hoch), `monat`, `monatsname`, `jahr`, `datum`; bei Tageszeiten `tageszeit`, `tageszeit_nr`; bei Uhrzeit `uhrzeit`, `stunde`, `minute`. Texte (Wochentag, Datum) in der Hauptsprache; Kurz-Wochentage fest hinterlegt. Namen sind reserviert, solange der Kalender an ist (`reservedNames(data)`), Warnung bei gleichnamigen Variablen. Editor: Abschnitt „Spielzeit & Kalender“ im Reiter „Projekt“, Reiter „Kalender“ unten (Ereignisliste + Editor), Aktions-Editor „Zeit vorspulen“; Test-Fenster zeigt Datum + Tageszeit/Uhrzeit.
- **4d – Logik-Kästen & Springer:** `core/nodes.ts` – Knoten = `knoten/<id>.json` (Format 1), Register `registerNodeType` (Grundregel 10) mit `outputs`/`run`/`mapFormulas`. Eingebaut: `condition` (Ja/Nein), `actions` (Werte ändern, nutzt Aktions-Register), `time` (Zeit vorspulen, löst Ereignisse aus), `back` (vorherige Seite), `timeBranch` (je Wochentag / Tageszeit / Uhrzeit-Bereiche + „Sonst“), `jump` (Absprung, `landingId`) und `landing` (Landepunkt, kein Eingang). Ziele überall `FlowTarget` = Seite oder Knoten (`targetFromId`: ID-Präfix entscheidet) → Seitenformat 6 (Migration 5 → 6 ohne Umbau). `flow.ts`: `enterTarget` folgt Knotenketten (max. 200 Schritte gegen Endlos-Kreise ohne Seite, Kreise mit Seite erlaubt), `followButton` nutzt es; `checkFlow` meldet offene Ausgänge, fehlende Ziele, Absprünge ohne Landepunkt, Erreichbarkeit durch Knoten und Kalender-Sprünge. Befehle `addNode`, `updateNode`, `setNodeOutput`, `removeNodes` (räumt Button-/Knoten-Verweise auf, Rückgängig exakt), `addLandingFor`. Umbenennen von Variablen ändert Formeln in Knoten. Editor: Knopf „+ Logik-Kasten“ im Ablauf (Menü mit Erklärung je Art), Kästen mit farbigem Rand und Ankern je Ausgang, verbinden per Linie wie bei Buttons, Entf löscht; rechts `flow/NodeProperties.tsx` (Register `registerNodeInspector`, „?“ an allen Feldern, Ausgänge als Auswahl, „🗑 Kasten löschen“); `components/TargetSelect.tsx` (Seiten + Logik-Kästen) auch im Button-Feld „Ziel“; Springer-Linie gestrichelt nur, solange Absprung oder Landepunkt ausgewählt ist; Absprünge zeigen den Namen ihres Landepunkts; „+ Neuen Landepunkt anlegen“ direkt am Absprung. Prüfen-Liste springt zum Kasten. App-Icon liegt unter `docs/assets/app-icon.png` (Einbau Etappe 8).
- **4e – Globale Regeln:** `core/rules.ts` – Regel = `regeln/<id>.json` (Format 1; `order` steht nur in der Datei, Regeln laufen der Reihe nach). Auslöser-Register `registerRuleTrigger` (Grundregel 10): `start`, `enterPage` (bestimmte oder jede Seite), `valueChange` (Variable oder fertiger Wert wie `tag`). Bedingung (Formel, leer = immer), Aktionen (Aktions-Register), „jedes Mal“ oder „nur einmal pro Spiel“ (`GameState.firedRules`), optional „danach zur Seite“. `runRules` + `changedNames` (vergleicht beobachtete Werte vorher/nachher, egal ob durch Button, Logik-Kasten, Kalender oder andere Regel); Ketten max. 5 tief. Eingebaut in `flow.ts`: `startGame` (Spielstart, dann Seite betreten; nimmt jetzt die Spielsprache), Seitenwechsel in `enterTarget`, Wert-Änderungen nach Button-Aktionen und jedem Logik-Kasten. Springt eine Regel auf eine Seite, folgt das Spiel nicht mehr dem Button-Ziel. `checkFlow` zählt Regel-Sprünge zur Erreichbarkeit. Umbenennen von Variablen ändert Auslöser, Bedingung und Aktionen. Befehle `addRule`, `updateRule`, `removeRule`, `moveRule`. `main/project-store.ts`: `readFolder`/`writeFolder` für knoten/ und regeln/. Editor: Reiter „Regeln“ unten (`screens/RulesPanel.tsx`, Liste + Bearbeiten wie Kalender, „?“ an allen Feldern, ↑↓ für die Reihenfolge).
- **4f – Übersicht & Debug:** `core/usage.ts` – `valueUsage(data, name)` (jede Stelle mit Lesen/Ändern, über `listProjectFormulas`; Seiten, Logik-Kästen, Regeln inkl. Auslöser, Ereignisse), `usageCounts`, `checkProjectFormulas(data, lang)` (Tippfehler, unbekannte Namen, falsche Art – mit „Meintest du …?“), `isPageLocation`. Editor: Variablenliste mit Spalte „Verwendung“ („2× gelesen · 1× geändert“, Liste mit Sprung zur Stelle; solange offen, leuchten im Ablauf alle Seiten/Kästen orange, die den Wert benutzen – `editor-ui.highlightName`). „Prüfen“ listet kaputte Formeln mit Ort, Klick springt hin. `components/locations.ts` (`useLocationLabel`, `useGoToLocation`): Element auf der Seite, Kasten im Ablauf, Regel/Ereignis im Reiter unten (`editor-ui.bottomTab` + `focus`). Test-Fenster: Knopf „🐞 Debug“ öffnet rechts `screens/DebugPanel.tsx` – alle Variablen live und änderbar (nur für den Test), Spieltag/Tageszeit/Uhrzeit, ausgelöste Einmal-Regeln (zurücksetzbar), bisherige Seiten.
- **Testspiel „Auslöser Mini“:** `examples/ausloeser-mini/` (echter Projektordner, in Pathwerk öffnbar, ohne Medien). Erzeugt aus denselben Befehlen wie im Editor durch `apps/editor/src/main/examples/ausloeser-mini.ts` (neu erzeugen: `PATHWERK_WRITE_EXAMPLE=1 npx vitest run ausloeser-mini`). Inhalt: geld/ruf/kamera/preis, Kalender mit Tageszeiten ab Mo. 4.1.2027, Seiten Titel/Studio/Shop/Pleite, Logik-Kästen Neues Spiel/Honorar/Zeit vergeht/Kamera kaufen/Zurück, Regeln „Miete alle 7 Tage“ (`tag % 7 = 0`) und „Pleite“ (`geld < 0` → Seite), Ereignis „Versicherung“ am Monatsersten. `ausloeser-mini.test.ts` spielt es bei jedem `npm test` durch (Prüfen sauber, Kauf, Shootings über den Tag, Miete, Versicherung, Pleite → Hauptmenü → neues Spiel).
- **Nach Davids Hinweis (16.12.2026):** Anker im Ablauf zeigen den **Namen** des Buttons (wie in der Ebenenliste), die Beschriftung für den Spieler klein in „…“ dahinter; ebenso in „Prüfen“ und der Verwendungs-Liste („Button („Kaufen“)“).
- **Nach Davids Rückmeldung zum Zwischenstand (15.12.2026):** Text-Hintergrund einschalten setzt Innenabstand auf mind. 24 px. Ereignis löschen = umrandeter Knopf „🗑 Ereignis löschen“ oben neben dem Namen (`.btn.danger-outline`; vorher rote Schrift auf rotem Grund). Ziel-Feld nur rot, wenn der Button weder Ziel noch Aktionen hat („– auf der Seite bleiben –“). **Datumsformat frei wählbar** (`CalendarSettings.dateFormat`, Bausteine T/TT, M/MM/MMM/MMMM, JJ/JJJJ, WW/WWWW, auch D/Y; Vorschläge `DATE_FORMAT_PRESETS`; `{datum}` enthält den Wochentag nur, wenn das Format W enthält) → kalender.json Format 2 mit `CALENDAR_MIGRATIONS`; `readOptionalFile` nimmt jetzt Migrationen. Davids Entscheidungen: Springer-Knoten mit eigenen Landepunkten (→ 4d); Layout-Vorlagen wie Folienmaster und Button-Stile wie Formatvorlagen (verbunden) als Zusatz-Etappe 4½ direkt nach Etappe 4; App-Icon → IDEEN.md.
- **Nach Claudes Test-Durchlauf auf Davids PC (16.12.2026):** Jahre unter 100 im echten Kalender (vorher wurde aus Jahr 1 → 1901; `utc()` mit `setUTCFullYear`). Startdatum gilt sofort, sobald es vollständig ist (`StartDateInput`). Bedingungs-Kasten: Platzhalter „leer = immer „Ja““. Veralteter Satz „…ab Etappe 3 im Node-Editor“ im Button-Inspektor entfernt. Absprünge heißen auch in Ziel-Auswahlen „Absprung: <Landepunkt>“ (`nodeTitle` jetzt im Kern). Doppelklick auf vorhandene Texte bearbeitet sie wieder (Zeigerfang der Arbeitsfläche lenkte den Doppelklick um → `elementsFromPoint`).
- **Nach Davids Rückmeldung zu 4d/4e (16.12.2026):** Bilder und Videos haben „Seitenverhältnis beibehalten“ (`lockRatio`, Standard an; Umschalttaste kehrt es beim Ziehen um) → Seitenformat 7 (Migration 6 → 7 setzt `lockRatio: true`). Verteilen geht schon ab zwei Elementen: zwei werden gleichmäßig über die Seite verteilt (`distributeFrames(…, page)`), ab drei wie bisher zwischen den äußeren. Verbindungen im Ablauf: ausgewählte Linie zeigt ✕ zum Löschen (`DeletableEdge`), Pfeilspitze ins Leere ziehen löscht sie, auf eine Seite ziehen hängt sie um; Entf geht weiterhin.
- **4½ – Layout-Vorlagen & Stile** (Davids Entscheidungen 16.12.: Vorlage gibt nur das Aussehen vor, **kein Ziel** – Ziele legt jede Seite selbst fest; Vorlagen-Elemente liegen **gesperrt** auf der Seite, entsperrt und geändert gelten sie nur dort; Text-Stile gleich mit):
  - Kern: `templates.ts` – Vorlage = `vorlagen/<id>.json` (Format 1, gleiche Form wie eine Seite + `isDefault`; Reihenfolge per `order` in der Datei). Seite bekommt `templateId` + `backgroundLinked`, jedes Element `fromTemplate { id, detached }` → Seitenformat 8 (Migration 7 → 8). Die Vorlagen-Elemente werden als echte, gesperrte **Kopien** auf die Seite gelegt (`applyTemplateToPage`), deshalb brauchen Player, Ablauf, Prüfen nichts Neues. Jede Änderung an einer Vorlage (alle Element-Befehle und `updatePage` erkennen `tpl_…`-IDs über `findBoard`/`mapBoard`) läuft durch `withTemplateSync` → `syncPageWithTemplate`: unveränderte Kopien werden ersetzt (Seiteneigenes bleibt: ID, Schloss, ausgeblendet, Button-Ziel), neue kommen hinter die letzte Kopie, gelöschte verschwinden, Reihenfolge wie in der Vorlage, Hintergrund solange verbunden. `applyElementChange` setzt `detached`, sobald man an einer Kopie mehr als Schloss/Ausblenden/Ziel ändert (Höhen-Anpassung mitwachsender Texte zählt nicht). Befehle `addTemplate` (erste = Standard), `updateTemplate`, `removeTemplate` (unveränderte Kopien gehen, geänderte bleiben als normale Elemente), `moveTemplate`, `setPageTemplate`, `resetToTemplate`, `resetBackgroundToTemplate` – alle als Vorher/Nachher-Stand (`boardsCommand`). Variablen-Umbenennen ändert auch Formeln in Vorlagen; Verwendungs-Zählung überspringt Vorlagen, Prüfen überspringt unveränderte Kopien (keine Doppelmeldungen).
  - Kern: `styles.ts` – `stile.json` (Format 1, fehlt sie → je ein „Standard“ für Button und Text). Element-Arten nennen ihre Stil-Eigenschaften über `styleKeys` (Register). Button/Text haben `styleId` + `styleOverrides`; `applyElementChange` merkt direkt geänderte Stil-Eigenschaften. Befehle `addStyleFromElement`, `setElementsStyle`, `resetElementsToStyle`, `updateStyleFromElement` (zieht alle Elemente auf Seiten und Vorlagen nach), `renameStyle`, `removeStyle` (Aussehen bleibt), `moveStyle` (oberster einer Art = Stil für neue Elemente, `withDefaultStyle`).
  - Editor: Bereich „Vorlagen“ unter der Seitenliste (anlegen, umbenennen, ★ Standard, nach oben, löschen; Zahl = benutzende Seiten), Seiten-Menü „Als Vorlage speichern“, neue Seiten bekommen die Standard-Vorlage. Vorlage anklicken → Arbeitsfläche bearbeitet sie (orange Leiste „wirkt auf n Seiten“, im reinen Ablauf wird auf „Seite“ umgeschaltet). Seiten-Eigenschaften: Feld „Vorlage“ (mit „?“), „Hintergrund wieder aus der Vorlage“. Ebenenliste zeigt 🔗 (folgt der Vorlage) bzw. ✎ (auf der Seite geändert). Element-Eigenschaften: Hinweis-Kasten mit „Auf Vorlage zurücksetzen“ / „Vorlage bearbeiten“; Abschnitt „Stil“ (Auswahl, „Weicht vom Stil ab: …“, „Auf Stil zurücksetzen“, „Stil von diesem Element übernehmen“, „+ Neuer Stil aus diesem Element“); direkt geänderte Felder mit orangem Strich (`components/StyleMark.tsx`). Reiter „Projekt“: Abschnitt „Stile“ (`screens/StylesSection.tsx`). „Ab dieser Seite testen“ auf einer Vorlage startet ab Spielstart; Vorschau zeigt auch Vorlagen.
- **Plan Etappe 5 (von David freigegeben 16.12.2026):** 5a Medien-Ordner + „Fälle“-Kasten + Regeln als Kästen im Ablauf · 5b Musik (läuft über Seiten weiter, Bereiche/Playlist, Aktionen, Ein-/Aus-/Überblenden, Spielstand merkt Titel + Position) · 5c Sounds + Standard-Klicksound (pro Button änderbar), Musik bei Sound/Video/Stimme weiter/leiser/anhalten, Klicksound beeinflusst Musik nie · 5d Video mit Ton, Kasten „Video abspielen“, **kleiner Video-Editor** (Anfang/Ende kürzen, Stücke herausschneiden, Ton; „Schnitt anwenden“ erzeugt per FFmpeg eine **neue Datei**, Original bleibt – Davids Entscheidung), Stabilisierung (`deshake`), Effekte Verwacklung/Qualität per Formel, **Zufalls-Medium** (Davids Wunsch 16.12.: Element mit beliebig vielen Fotos/Videos, beim Betreten der Seite wird zufällig eins gezeigt) · 5e Animationen + Seitenübergänge · 5f System-Werte (Lautstärken, Vollbild, Sprache, Textgeschwindigkeit, Untertitel), Elemente Schieberegler + Schalter, Untertitel je Sprache (tippen/SRT/VTT) · 5g Testspiel + Prüfen (fehlende Ton-/Videodateien). Keine neuen Abhängigkeiten (Web Audio, vorhandenes FFmpeg).
- **5a – Medien-Ordner, „Fälle“, Regel-Kästen:** Kern: Logik-Kasten `cases` in `nodes.ts` (Zeilen `{ id, name, condition, actions }`, Ausgang je Zeile über feste ID `c…` + „Sonst“; erste passende Zeile gewinnt, leere Bedingung = immer; `createCaseRow`; Formeln werden beim Umbenennen mitgeändert). Medien-Ordner = Kategorien: `medien.json` Format 2 (Migration 1 → 2: `folders: []` für leere, selbst angelegte Ordner), `mediaFolders`, Befehle `addMediaFolder`, `moveAssetsToFolder`, `renameMediaFolder` (alle Medien wandern mit, Dateien ziehen beim Speichern um), `removeMediaFolder` (nur leere). Ordnernamen werden wie Kategorien bereinigt (klein, ä → ae). Editor: Fälle-Inspektor (Name am Ausgang, Wenn, Dann, ↑↓✕, „+ Fall“); jede Regel erscheint automatisch als Kasten ⚡ im Ablauf (gestrichelter Rand, Position in `ablauf.json`, ohne Platz in einer Reihe unter allem), Ausgang „danach zur Seite“ mit gestrichelter Linie, Linie ziehen/löschen ändert `goto`, Klick öffnet die Regel im Reiter „Regeln“, Entf löscht die Regel (`ruleWhen` aus `RulesPanel.tsx`). Medien-Reiter: Ordnerspalte links (Alle, Ordner mit Anzahl, Doppelklick = umbenennen, ✕ bei leeren, „+ Ordner“, „?“), Medien aller Arten auf einen Ordner ziehen = verschieben (`ASSET_MOVE_TYPE`).
- **5b – Musik:** Kern `music.ts`: Seite hat `music` (`mode` keep/play/stop + Playlist `tracks`, `shuffle`, `loop`, `fade` in ms, max. 10 s) → Seitenformat 9 (Migration 8 → 9: `mode: 'keep'`). Was laufen soll, steht im Spielstand unter `$music` (JSON mit `seq`, zählt bei jedem Neustart hoch) – so speichern Spielstände die Musik später automatisch mit. `playMusic` (dieselbe Playlist läuft ohne Unterbrechung weiter = „Musik-Bereich“), `stopMusic`, `enterPageMusic` (in `startGame`, `enterTarget` und bei Regel-Sprüngen), Aktion `music` (Abspielen/Anhalten, „neu beginnen“) für Buttons, Kästen, Regeln, Ereignisse. Musik-Titel zählen als benutzte Medien der Seite (`pageAssetIds`). Player: `music.tsx` `MusicPlayer` (in `GameView`, außerhalb der Seite; Überblenden über Lautstärke-Rampe, nächster Titel/zufällig/Wiederholen, fehlende Dateien werden übersprungen, Lautstärke-Eingang für 5f). Editor: `components/MusicFields.tsx` – Abschnitt „Musik“ in den Seiten-Eigenschaften (Weiterlaufen lassen / Abspielen / Anhalten, Playlist mit ↑↓✕, Zufällig, Wiederholen, Überblenden in s, „?“), Aktions-Editor „Musik“. Noch offen bis 5f: Lautstärke-Regler; bis 7: Position im Spielstand (Titel steht schon drin).
- **5c – Sounds & Klicksound:** Kern `sounds.ts`: Aktion `sound` (Sound-Medium, Lautstärke %, Musik währenddessen `keep`/`duck`/`pause`) legt einen Eintrag in die Warteliste `$sounds` im Spielstand (laufende Nummer `n`, nur die letzten 8). Standard-Klicksound `Project.clickSound` → projekt.json Format 3 (Migration 2 → 3), Button `clickSound` (`default`/`none`/Medium) → Seitenformat 10 (Migration 9 → 10), `clickSoundOf`, `setClickSound`; eigene Klicksounds zählen als benutzte Medien. Player `sounds.tsx`: `SoundPlayer` spielt nur neue Nummern (nichts Altes nach dem Laden), `playSound`, `holdMusic` (Musik leiser auf 30 % bzw. anhalten, danach an derselben Stelle weiter; `MusicPlayer` hört über `subscribeMusicHold` zu); Klicksound spielt `GameView` direkt beim Klick auf einen freien Button – nie mit Einfluss auf die Musik. Editor `components/SoundFields.tsx`: „Standard-Klicksound“ im Reiter „Projekt“, Feld „Klicksound“ im Button-Inspektor, Aktions-Editor „Sound abspielen“ mit „Musik währenddessen“ (alle mit „?“).
- **5d – Video:** Kern: Effekte `shake`/`quality` (Formeln, 0–100; `EffectProps`, `mapEffectFormulas`) an Bild, Video und Zufalls-Medium; Video `musicDuring` (Standard „leiser“) → Seitenformat 11 (Migration 10 → 11). `video.ts`: Vollbild-Video als Aktion `video` und Logik-Kasten `video` („Video abspielen“: Video, Musik währenddessen, überspringbar) über Warteliste `$videos` – das Spiel geht sofort weiter, der Player legt das Video darüber; Element `randomMedia` (Zufalls-Medium: Liste von Fotos/Videos, Darstellung, Rundung, Video-Optionen, Effekte; `pickRandom`, `effectAmount`). `media.ts`: `VideoCut`, `keptSegments` (Anfang/Ende + herausgeschnittene Stücke → behaltene Abschnitte), `cutDuration`, `videoFilterGraph` (trim/atrim + concat, Lautstärke, `deshake`, Skalierung). `formula`: `evaluateValue`. Player: `Effects`-Hülle (Verwacklung als CSS-Animation mit Stärke, Qualität als Weichzeichner; Formeln mit Variablen nur im Spiel), Videos halten die Musik an/leiser, solange sie mit Ton laufen (`useVideoMusicHold`), `RandomMediaRenderer` (würfelt beim Betreten der Seite, Editor zeigt das erste + 🎲-Anzahl; `RenderContext.isVideo`), `video-overlay.tsx` `VideoOverlay` (Vollbild, Klick überspringt, Musik nach Einstellung). Electron: `convertVideo(…, { stabilize, cut })` mit `-filter_complex`; Import-Einträge können `stabilize`, `fromAssetId` + `cut` + `name` haben (geschnittene Fassung = neue Datei aus der aktuellen Datei des Originals, eigener Hash, nie „doppelt“). Editor: Werkzeug „🎲 Zufall“, Inspektor Zufalls-Medium, Effekt-Felder an Bild/Video, „Musik währenddessen“ am Video, Kasten/Aktion „Video abspielen“, Import-Dialog „Videos stabilisieren“, **Video-Editor** (`screens/media/VideoEditorDialog.tsx`, Knopf „✂ Video schneiden“ in den Medien-Eigenschaften: Vorschau, Zeitleiste, Anfang/Ende mit „⏱ hier“, beliebig viele Stücke herausschneiden, Ton entfernen/Lautstärke, Name; „Schnitt anwenden“ → neue Datei, Original bleibt). Echter FFmpeg-Test (Schnitt 4 s → ca. 2 s, Stabilisieren).
- **5e – Animationen & Übergänge:** Kern `motion.ts`: jedes Element hat `animation` (`none`/Einblenden/4× Hereingleiten/Heranzoomen/Aufploppen, Verzögerung, Dauer; max. 10 s); Button `transition` (`default` oder eigener); Projekt `transition` (Standard-Seitenübergang: keiner/Überblenden/über Schwarz/schieben links/rechts/oben + Dauer; neue Projekte: Überblenden 0,35 s, alte Projekte: keiner) → projekt.json 4 (Migration 3 → 4), Seitenformat 12 (Migration 11 → 12), `transitionFor`, `setTransition`, `ElementChange.animation`. **Wichtig:** Vorlagen merken jetzt `pageFormat` und durchlaufen beim Öffnen dieselben Seiten-Migrationen (`migrateTemplate`, `readFolder(…, upgrade)`) – sonst wären Vorlagen aus 4½ seit 5c ungültig gewesen. Player `motion.ts`: Keyframes einmal ins Dokument, `animationStyle` (nur im Spiel), `transitionStyles`; `GameView` legt die vorige Seite still unter die neue (Übergang vom Button-Klick oder Projekt-Standard, auch bei Regel-Sprüngen). Editor `components/MotionFields.tsx`: „Erscheinen“ an jedem Element, „Seitenübergang“ am Button, „Seitenübergang (Standard)“ im Reiter „Projekt“ (alle mit „?“).
- **5f – Einstellungen, Regler, Untertitel:** Kern `settings.ts`: Einstellungen des Spielers als System-Werte (deutsch + englisch): `lautstaerke_gesamt/musik/effekte/stimme/video` (0–100), `vollbild`, `sprache` (nur angebotene Sprachen), `textgeschwindigkeit`, `untertitel`, `tutorials`; gespeichert im Spielstand unter `$set.<name>`, lesbar in Formeln, änderbar per Aktion (`registerSettingWriter` in `applyAction`), `volumeOf`. `flow.ts` `setValueByName` (Regler/Schalter: Variable oder Einstellung setzen, danach Regeln „Wert ändert sich“). `controls.ts`: Elemente `slider` (Ziel-Name, von/bis/Schritt, Zahl anzeigen, Farben) und `toggle` (Ziel-Name, Farben an/aus/Knopf); Ziel wird beim Umbenennen mitgeändert → Seitenformat 13. Untertitel: `MediaAsset.subtitles` je Sprache (`SubtitleCue` von/bis/Text) → medien.json 3, `parseSubtitles` (SRT + VTT), `subtitleAt`, Befehl `setSubtitles`. Player: Lautstärken für Musik/Sounds/Klick/Videos/Vollbild-Video aus den Einstellungen, Spielsprache aus `sprache`, Vollbild per Fullscreen-API, Schieberegler (ziehen, Pfeiltasten) und Schalter im Spiel, Untertitel unten im Video (`SubtitleLine`, nur wenn `untertitel` an; Sprache → Hauptsprache). Editor: Werkzeug „🎚 Regler“ (Schieberegler/Schalter), Inspektoren mit Auswahl „Stellt ein“ (eigene Variablen der passenden Art + Einstellungen), Dialog „💬 Untertitel“ in den Medien-Eigenschaften von Videos (Sprache, Zeilen von/bis/Text, „+ Zeile ab aktueller Stelle“, SRT/VTT laden). **Offen für Etappe 7:** Einstellungen sollen getrennt vom Spielstand gespeichert werden (heute setzt „Neustart“ sie zurück).
- **5g – Testspiel & Prüfen:** Kern `media-check.ts` `checkMedia(data)`: meldet Medien, die benutzt werden, aber nicht mehr in `medien.json` stehen (Seiten-Hintergrund, Seiten-Musik, Elemente, eigener und Standard-Klicksound) sowie Aktionen „Sound/Video/Musik abspielen“ und Kästen „Video abspielen“ ohne gewählte Datei – in Seiten, Logik-Kästen (auch Fälle-Zeilen), Regeln und Ereignissen. Orte `{ kind: 'page' | 'project', … }` zusätzlich zu den bisherigen (`useLocationLabel`/`useGoToLocation`). „Prüfen“ zeigt sie als ⚠ mit Sprung zur Stelle. Testspiel „Auslöser Mini“ hat jetzt ein Einstellungsmenü (Seite „Einstellungen“ mit Schieberegler Musik-Lautstärke, Schalter Untertitel, Anzeige `{lautstaerke_musik}`), der automatische Durchlauf prüft es mit; Prüfen inkl. Medien ist sauber. Das Testspiel bleibt ohne Medien (Musik/Sounds kann man darin nicht automatisch hören).
- **Davids Wunsch nach 5g (16.12.2026): „Werte ändern“ mit mehreren Einträgen** (freigegeben): Kasten `actions` hat `entries: [{ id, name, actions }]` statt `actions` → knoten/<id>.json Format 2 (`NODE_MIGRATIONS` 1 → 2: bisherige Aktionen werden Eintrag mit ID `out`, Verbindung „Weiter“ bleibt). Je Eintrag eigener **Eingang** und Ausgang (gleiche ID). Kern: `NodeDefinition.inputs` + `run(props, ctx, input)`, `nodeInputs` (leer bei nur einem Eingang), Ziel `{ kind: 'node', nodeId, input? }`, Schlüssel „Kasten#Eintrag“ (`targetFromId` liest ihn, `targetKey` schreibt ihn), `checkFlow` meldet Ziele auf gelöschte Einträge, `removeActionsEntry` (räumt Button-/Kasten-Verweise auf, Rückgängig exakt), `createActionsEntry`. Unbekannter Eingang → erster Eintrag. Editor: Inspektor „Einträge“ (Name, Aktionen, ↑↓✕, „+ Eintrag“; beim ersten Hinzufügen bekommt auch Eintrag 1 einen Namen), Ablauf zeigt je Eintrag links einen Eingang neben dem Ausgang, Verbinden auf einen bestimmten Eingang, Ziel-Auswahlen „Kasten › Eintrag“. Testspiel: Kameraladen mit Einsteiger- und Profi-Kamera in einem Kasten (`profi`, `profipreis`, Profi-Bonus im Honorar).
- **Davids Wunsch (16.12.2026): Eckrundung für Medien:** Videos haben jetzt `borderRadius` (Feld im Video-Inspektor; Bilder und Zufalls-Medien hatten es schon) → Seitenformat 14 (Migration 13 → 14: vorhandene Videos 0). Projekt `mediaRadius` = Standard-Eckrundung neuer Bilder/Videos/Zufalls-Medien (Grundeinstellung 25 px, `DEFAULT_MEDIA_RADIUS`) → projekt.json 5 (Migration 4 → 5 setzt 25; vorhandene Elemente bleiben unverändert). `setMediaRadius`, `withMediaRadius` (Canvas wendet es auf neu erzeugte, nicht eingefügte/duplizierte Elemente an). Reiter „Projekt“: Feld „Eckrundung für neue Bilder & Videos“ mit „?“.
- **Davids Meldung „Tageszeit wird übersprungen“ (16.12.2026):** kein Fehler im Kalender (6 Tageszeiten laufen sauber durch, mit Davids Projekt nachgeprüft): Button „Studio“ auf „Altstadt“ hat die Aktion „Zeit vorspulen“ **und** führt in den Kasten „Zeit vorspulen 1“ (= +2); „Schlafen“ ebenso (+1 und „bis Morgen“ → nachts ein ganzer Tag). Neu: „Prüfen“ meldet `doubleTime` (Button mit Zeit-Aktion, dessen gerader Weg – über Absprung/Landepunkt/„Werte ändern“ – gleich wieder in Zeit vorspulen führt; `advancesTimeNext` in `flow.ts`).
- **Logo, Icon, Versionsstand (16.12.2026, Davids Wunsch):** Icon als Vektor nach Davids Entwurf (`apps/editor/build/icon.svg` → `icon.png` 1024, `icon.ico`; `resources/icon.png` als Fenster-Icon über `main/app-icon.ts` mit `?asset`), Logo mit Schriftzug `docs/assets/logo.svg`/`logo-dunkel.svg` (+ PNG). Kopfleiste und Startseite zeigen das Icon. Versionsstand unten in der Statusleiste (Start und Editor): `VersionLabel` – „Pathwerk 0.5.0 · <Git-Stand> · Datum“ aus `__PATHWERK_BUILD__` (in `electron.vite.config.ts` beim Start/Bauen ermittelt; „+“ hinter dem Git-Stand = ungespeicherte Code-Änderungen). Version jetzt 0.5.0 (Etappe 5). Einbau in den Installer bleibt Etappe 8.
- **Zusatz-Etappe „Personen, Orte & Objekte“ (Plan von David freigegeben 16.12.2026, Teile A–E fertig 16.12.2026 – wartet auf Davids Test).** Davids Entscheidungen: Felder je Art „fest“ oder „ändert sich im Spiel“; Besitz vorerst über ein Feld `besitzt` (Inventar später); Wiederholer gleich mit.
  - **A – Arten & Objekte:** `core/objects.ts` – Art = `arten/<id>.json` (Name, Zeichen, Felder `{ id, name, kind number/text/bool, mode fixed/state, initial }`), Objekt = `objekte/<id>.json` (Art, Kurzname `key`, Name + Beschreibung je Sprache, Hauptbild, Bilder-Ordner `{ id, name, assetIds }`, Werte je Feld-ID); Reihenfolge per `order` in der Datei (`ordered` in `project-store.ts`). ID-Präfixe `art_`/`obj_`. Formeln: `profikamera.preis`, `.name`, `.info`/`.beschreibung` über `registerSystemValues`; Felder „ändert sich im Spiel“ im Spielstand unter `$obj.<Objekt>.<Feld>` (Schreiben über `registerSettingWriter`, feste Felder bleiben fest). Befehle `addObjectType`, `updateObjectType` (Feld umbenennen schreibt `key.feld` und – wenn keine Variable so heißt – kurzes `feld` in allen Formeln um), `removeObjectType` (nur leer), `addObject`, `updateObject` (Kurzname umbenennen → `alt.*` → `neu.*`), `removeObject`, `moveObject` – alle als Vorher/Nachher-Stand. `objectKeyProblem`, `fieldNameProblem`, `suggestKey`. Editor: Reiter „Objekte“ unten (`screens/ObjectsPanel.tsx`: Arten | „⚙ Felder“ + Objekte | Bearbeiten).
  - **B – „Gilt für“:** `context` an Element, Seite, Logik-Kasten und Eintrag in „Werte ändern“ → Seitenformat 15, Knotenformat 3 (Migrationen setzen `null`). `variables.ts`: `CONTEXT_KEY = '$ctx'` (aktuelles Objekt im Spielstand), `registerContextResolver` – innerhalb eines Objekts haben seine Felder Vorrang (`preis`, `name`, `info`), `applyAction` schreibt `besitzt = wahr` auf `key.besitzt`; `gameEnvironment(data, values, objectId?)`; `knownNames` kennt die kurzen Feldnamen. `followButton`: „Gilt für“ von Button bzw. Seite wird zum aktuellen Objekt; „Gilt für“ an Kasten/Eintrag gilt nur während er rechnet (`withContext`). Player: `RenderContext.envFor`, `PageView` gibt jedem Element seine Umgebung (Element → Seite → aktuelles Objekt). Editor: `components/ObjectSelect.tsx` („– aktuelles Objekt –“ / „– wie die Seite –“ / „– wie der Kasten –“), erscheint nur, wenn es Objekte gibt.
  - **C – Bilder aus Objekten:** Bild-Element `fromObject: { folder: null | Name }` (Hauptbild bzw. bei jedem Betreten zufällig aus dem gleichnamigen Ordner) → Seitenformat 16. `objectImages`, `objectFolderNames`. Werkzeug „Bild“ → „🖼 Bild aus Objekt“; Bild-Inspektor „Bild: Datei / Hauptbild / zufällig aus Ordner“.
  - **D – Wiederholer:** `core/repeater.ts` – Element `repeater` (Art, „Nur wenn“, Sortieren nach Feld oder `name`, absteigend, Spalten 1–12, Abstände, Höchstzahl). Der Rahmen = eine Zelle; alles mit Mittelpunkt im Rahmen wird je Objekt kopiert (`expandRepeaters`, `repeaterItems`, `repeaterOf`, `cellOffset`), jede Kopie „gilt für“ ihr Objekt. Player: `RenderContext.expandPage` (Spiel und Vorschau). Editor: Werkzeug „🔁 Wiederholer“, Inspektor `components/RepeaterFields.tsx` (zeigt Anzahl mit Startwerten), weitere Zellen blass (`repeater-ghosts`), Verschieben des Rahmens nimmt den Inhalt mit, erste Zelle zeigt das erste Objekt.
  - **E – Prüfen & Testspiel:** `core/object-check.ts` `checkObjects` (gelöschtes „Gilt für“, Wiederholer ohne Art / ohne Inhalt, fehlende Bilder von Objekten) in „Prüfen“, Klick springt hin (auch zum Objekt im Reiter, `focus.kind = 'object'`). Medien-Eigenschaften zeigen „Benutzt von Objekten“. Testspiel: Art „Kamera“ (preis, qualitaet, besitzt) mit Kompakt/Spiegelreflex/Vollformat, Seite „Kameraladen“ mit Wiederholer (`nicht besitzt`, nach Preis) und **einem** Kasten `geld -= preis`, `besitzt = wahr`; der Durchlauf kauft die Kompaktkamera, prüft gesperrten Kauf mit Hinweis „{name} kostet {preis} €“.
  - Hinweis: E2E-Tests „5e Animation“ und „Gilt für“ scheitern selten unter Last (alleine grün) – beobachten.
- **Plan Etappe 4 (Vorschlag 15.12.2026):**
  - **4a Formelsprache** (`core/formula/`): eigener Zerleger + Rechner, kein `eval`. Zahlen, Texte, Ja/Nein, Listen; `+ - * / %`, Vergleiche, `und/oder/nicht` (auch `and/or/not`), Klammern, Funktionen (`min`, `max`, `abs`, `runden`, `wenn`, `länge`, `enthält` …), Text mit `{geld}`. Fehlermeldungen DE/EN/ES mit Stelle. Formeln speichern Namen, Umbenennen einer Variable passt alle Formeln an.
  - **4b Variablen** (`variablen.json`, Reiter „Variablen“ unten): Name, Art, Startwert, Min/Max, Beschreibung; Werte bleiben in Min/Max.
  - **4c Buttons & Elemente:** Button-Bedingung (sonst ausgegraut mit Hinweis oder ausgeblendet), Aktionen (`geld -= preis`, Wert setzen, Meldung zeigen), Sichtbarkeits-Bedingung an jedem Element, `{…}` in jedem Text = Wert-Anzeige (mit Zahlenformat).
  - **4d Logik-Knoten im Ablauf** (`knoten/<id>.json`): Bedingung (Ja/Nein-Ausgang), Werte ändern, Zurück zur vorherigen Seite.
  - **4e Globale Regeln** (`regeln/<id>.json`, Liste rechts im Reiter „Projekt“ oder eigener Bereich): Auslöser (Spielstart, Seite betreten, Wert ändert sich) + Bedingung + Aktionen, einmalig/jedes Mal.
  - **4f Übersicht & Debug:** Wo wird eine Variable gelesen/geändert (Klick springt hin, Hervorhebung im Ablauf); Prüfen findet kaputte Formeln und unbekannte Namen; Test-Fenster mit Debug-Leiste (Live-Werte, zum Ausprobieren änderbar).
  - **4g Spielzeit & Kalender** (Davids Wunsch 15.12.2026): Zeit vergeht nur durch Aktionen („+1 Tag“, „+2 Std.“, „nächste Tageszeit“). Pro Projekt wählbar: Zeiteinheit (ganze Tage / Tage + frei benannte Tageszeiten / Uhrzeit mit Stunden und Minuten) und Kalender (echter Kalender mit 28–31 Tagen, Schaltjahren, Startdatum / vereinfachter Kalender mit einstellbaren Tagen je Monat). Fertige Werte `tag`, `wochentag`, `woche`, `monat`, `jahr`, `datum`, `tageszeit`, `uhrzeit`. **Wiederkehrende Ereignisse** (`ereignisse.json`): Wann (täglich zu Tageszeit/Uhrzeit, Wochentage, alle n Tage/Wochen, Tag im Monat, Datum im Jahr, ab/bis) + Was (Aktionen, Meldung, auf Seite springen). **Tagesablauf-Kreislauf** im Ablauf: Knoten „Zeit vorspulen“ und „Nach Zeit verzweigen“ (je Tageszeit/Wochentag/Uhrzeit-Bereich ein Ausgang), Kreise wie Morgen → Arbeit → Abend → nächster Tag sind erlaubt.
  - **Testprojekt** `examples/ausloeser-mini/` (Geld, Ruf, Tag, Shop mit Preis, Miete jeden Monat bzw. alle 7 Tage) wird bei jedem `npm test` automatisch durchgespielt.
- **Entscheidungen:** Auto-Speichern alle 2 Minuten. Kein fester Standard-Speicherort. Projektordner behält Groß-/Kleinschreibung und Leerzeichen, Umlaute werden ersetzt („Auslöser Mini“ → `Ausloeser Mini`). Tägliche Sicherungen werden 30 Tage aufbewahrt (von David bestätigt). Sicherungen enthalten nur JSON-Dateien, keine Medien. `medien.json` ist neu, aber abwärtskompatibel (fehlt sie, ist das Register leer) – deshalb kein Sprung der `formatVersion`. Medien-Dateien ziehen erst beim Speichern an ihren endgültigen Platz. Tondateien über 5 MB werden beim Import als Musik vorgeschlagen, sonst als Sound. Etappe 2: 12 Schriften mitgeliefert, eigener Schrift-Import später (IDEEN.md); Seiten-Ordner ja; zweite Hochformat-Anordnung: Datenmodell jetzt, Bedienung in Etappe 7. Mausrad zoomt (ohne Strg). Standard-Verankerung neuer Elemente: Mitte/Mitte (verhält sich wie bisher, bis der Entwickler etwas anderes wählt). Formate seit 16.12.2026 (Objekte): projekt.json 5, medien.json 3, Seiten 16, arten/<id>.json 1, objekte/<id>.json 1, Vorlagen merken `pageFormat`, vorlagen/<id>.json 1, stile.json 1, variablen.json 1, kalender.json 2, farben.json 1, ablauf.json 1, knoten/<id>.json 3, regeln/<id>.json 1. „Gesperrt“-Aussehen der Buttons wird erst mit Bedingungen (Etappe 4) im Spiel benutzt. Davids Video-Ideen (Verwacklung, Qualität in %, Stabilisierung – formelgesteuert für Fähigkeitsstufen) sind für Etappe 5 vorgemerkt (IDEEN.md).
- **Offene Punkte:** Der FFmpeg-Download (Windows-ZIP über `tar.exe`) konnte in der Entwicklungsumgebung nicht ausgeführt werden – beim ersten `npm install` auf Davids PC prüfen. Electron wird per `postinstall` geladen (ca. 100 MB), FFmpeg ebenfalls (ca. 100 MB). Windows-PowerShell ggf. `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. EN/ES-Texte nicht muttersprachlich geprüft.
