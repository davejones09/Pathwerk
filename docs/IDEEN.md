# Ideen für später

Neue Wünsche, die nicht zur aktuellen Etappe gehören, kommen hierher und werden später einer Etappe zugeordnet.

| Idee                                                                                                                                              | Vorgeschlagen am | Passende Etappe                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------------------------- |
| „Papierkorb leeren“ für `medien/_geloescht` (endgültig löschen mit Nachfrage)                                                                     | 15.12.2026       | 8 · Feinschliff                                       |
| Mitgeliefertes FFmpeg für macOS (LGPL-Build)                                                                                                      | 15.12.2026       | 7 · Export                                            |
| Video-Vorschau mit Spulen (Bereichsanfragen im Vorschau-Schema)                                                                                   | 15.12.2026       | 5 · Ton, Video & Effekte                              |
| Eigene Schriftdateien importieren (TTF/OTF/WOFF) zusätzlich zu den 12 mitgelieferten                                                              | 15.12.2026       | 8 · Feinschliff                                       |
| Medien im Web-Export erschweren (z. B. verschlüsselt verpacken) – ganz verhindern lässt sich Kopieren im Browser nie                              | 15.12.2026       | 7 · Export                                            |
| Video-/Bild-Effekt „Verwacklung“ (Stärke 0–100 %, per Formel steuerbar, z. B. `100 - skill.ruhige_hand * 10`) – ein Video, viele Fähigkeitsstufen | 15.12.2026       | 5 · Effekte (Formel aus 4)                            |
| Video-/Bild-„Qualität in %“ (Auflösung absenken → verpixelt/weich, per Formel steuerbar, z. B. `kamera.aufloesung`)                               | 15.12.2026       | 5 · Effekte (Formel aus 4), passt zu Bild-Stufen in 6 |
| Videostabilisierung beim Import (FFmpeg-Filter `deshake`, LGPL; `vid.stab` ist GPL und fällt weg) – optionaler Haken im Import-Dialog             | 15.12.2026       | 5 · Ton, Video & Effekte                              |
| Hintergrund-Transparenz getrennt von Element-Deckkraft                                                                                            | 15.12.2026       | 3 · vorab (3.0) – erledigt                            |
| 10 zuletzt verwendete Farben + Farbbibliotheken                                                                                                   | 15.12.2026       | 3 · vorab (3.0) – erledigt                            |

## Davids Wünsche nach Zwischenstand 2 von Etappe 4 (15.12.2026)

- **Springer-Knoten** im Ablauf: „Absprung: Name“ → unsichtbare Verbindung → „Landepunkt: Name“, mehrere Absprünge zu einem Landepunkt möglich. → **Etappe 4d**
- **Layout-Vorlagen wie Folienmaster:** Elemente einer Vorlage erscheinen auf allen Seiten, die sie benutzen; Änderung an der Vorlage wirkt überall (z. B. Datum, Geld immer an derselben Stelle). → **Zusatz-Etappe 4½, direkt nach Etappe 4**
- **Button-Stile wie Formatvorlagen:** Farben, Schrift, Rahmen, Zustände als benannter Stil; verbundene Buttons ändern sich mit. → **Zusatz-Etappe 4½**
- **App-Icon / Logo:** Davids Entwürfe (dunkelblau, blau-lila Knoten, oranger Weg zur Burg). Empfehlung: Schriftzug für Startseite/Website, für das Icon vereinfachte Variante ohne Schrift. → Icon + Logo erstellt und eingebaut (16.12.2026); Installer-Icon in **Etappe 8**

## Rückmeldungen aus Davids Testspiel (16.12.2026)

- **Medien-Reiter mit eigenen Ordnern** – Medien in selbst angelegten Ordnern ablegen und sortieren (zusätzlich zu Art/Kategorie). → Etappe 5 oder vorgezogen als kleiner Zusatz.
- **Logik-Kasten „Fälle“** – ein Kasten mit mehreren Zeilen „Wenn … dann Werte ändern“ und je einem eigenen Ausgang (statt Kette aus Bedingung + Werte ändern je Kamera). → Etappe 6 (Daten & Systeme) oder vorgezogen.
- **Mehrere Klick-Bedingungen mit je eigenem Hinweis** am Button (z. B. „Zu wenig Geld“ / „Ruf zu niedrig“). → offen, mit David absprechen.

## Personen, Orte & Objekte (Davids Wunsch 16.12.2026, „ganz dringend“)

- Eigener Bereich zum Anlegen von Personen, Orten, Objekten (frei benennbare Arten).
- Je Eintrag: Name, Beschreibung, Hauptbild (wie ein Icon, aber ein richtiges Bild), weitere Bilder in Ordnern (z. B. zufällig abspielen), eigene Werte (z. B. preis, foto, laune).
- In Texten `{info}`/`{preis}` des gewählten Objekts anzeigen; im Kasten „Werte ändern“ ein Objekt wählen und `geld -= preis` schreiben – Pathwerk weiß, welcher Preis gemeint ist.
- Grundlage für Charakter-Statistiken und große Spiele. Überschneidet sich mit Etappe 6 (Datentabellen, Figuren-Editor) → Plan mit David abstimmen.
- Dazu gehört: Kasten „Werte ändern“ mit mehreren Einträgen (je Eintrag eigener Eingang + Ausgang), Plan vom 16.12. wartet auf OK.

## Etappe 6 (Plan von David freigegeben 16.12.2026)

- **Code-Baustein** für Profis → aus Etappe 6 herausgenommen, **ganz ans Ende (Etappe 8)**, nur falls jemand ihn braucht (David: „Die Software ist ja auf ‚ohne Programmieren‘ ausgelegt“).
- **Datentabellen** → werden durch die Objekte + eine Tabellenansicht im Reiter „Objekte“ ersetzt (6c).
- **Balken & Diagramme** (Davids Wunsch, z. B. für Kampfsysteme) → neu in 6b.
- **Zufällig auftauchende Bilder/Videos mit einstellbarer Prozentzahl** (Davids Wunsch) → 6a.

## Davids Wünsche (17.12.2026, nachts)

- **„Erscheinen“ per Klick in Reihenfolge** – bei „Erscheinen“ zusätzlich wählbar: „beim Klick“ mit Reihenfolge-Nummer. Ein Klick irgendwo auf den Bildschirm zeigt das nächste Element (z. B. Chat-Nachrichten nacheinander), erst am Ende erscheint der Button „Weiter“. Wie Klick-Animationen in PowerPoint. Buttons dahinter erst klickbar, wenn sie erschienen sind. → **Prüfstein** (beim Nachbau von „Auslöser“ einplanen), passt auch zur Dating-Simulation.
- **Weitere Genres zum Prüfen vor einem Verkauf:** RPG mit Kämpfen, Dating-Simulation, Mystery/Escape-Room (alternativ Lern-/Quizspiel). Erst nach „Auslöser“. Zu erwartende Lücken: mehrere Gegner gleichzeitig, Timing von Angriffs-Animationen, Eingabefeld + Auswahlliste (geplant, noch nicht gebaut), unsichtbare Klickflächen, Gegenstände aufeinander ziehen, Text überspringen/Rückblick, Galerie. → nach dem Prüfstein, vor/mit Etappe 8.
- **Eingebautes Handbuch + geführte Tutorials** (Davids Idee): Klick auf „?“ öffnet zuerst die passende Stelle im eingebauten, durchsuchbaren Handbuch, von dort „Zeig's mir im Tutorial“. Tutorials jederzeit startbar, mit Davids eigenen Medien (Musik, Sounds, Bilder, Videos) für Käufer. Erst ein 10-Minuten-Einstieg („Erste Klick-Geschichte“), dann je Genre (Auslöser, RPG, Dating, Mystery) Kapitel à ca. 15 Min.; Pathwerk merkt den Fortschritt, zeigt orange auf die Stelle und prüft im Projekt, ob der Schritt wirklich erledigt ist; Kapitel überspringbar (fertigen Stand laden). Jedes Tutorial wird bei jedem Testlauf automatisch durchgeklickt. Die fertigen Spiele liegen als Beispielprojekte bei. → **Etappe 8** (Handbuch-Gerüst evtl. früher, Inhalt aus dem Spickzettel).
- **Kapitel als Tabs im Ablauf** (Davids Idee): Jeder Tab = ein Kapitel bzw. Bereich (gekoppelt an den gleichnamigen Seitenordner). Absprünge/Landepunkte funktionieren tab-übergreifend („Kapitel 2 › Studio“); am Absprung Häkchen **„Kapitelsprung“**, an Seiten (und Landepunkten) Häkchen **„Kapitelübergreifend“** (= darf aus anderen Kapiteln angesprungen werden). Fehlt eins davon bei einem Sprung zwischen Kapiteln, warnt „Prüfen“ – verhindert versehentliche Schleifen/Rückfälle. Direkte Verbindung zu einer Seite in einem anderen Tab zeigt einen Platzhalter „→ Studio (Kapitel 1)“, Klick springt hin. Eigener Tab „Regeln & Ereignisse“. Dazu farbige Rahmen mit Überschrift innerhalb eines Tabs und Suche (Strg+F) nach Seiten/Kästen. → **direkt nach dem Prüfstein** (bzw. währenddessen, wenn der Neubau es braucht).
- **Text-Buttons / Links im Text** (Davids Wunsch): Eine Textpassage innerhalb eines Texts als Button markieren (z. B. „Geh ins [Studio]“). Im Spiel standardmäßig blau (wie ein Link), aber wie normale Buttons anpassbar (Farbe, unterstrichen, Maus-drüber, Klicksound); hat Ziel, Aktionen und „Klickbar nur wenn“ wie ein Button und bekommt einen eigenen Anker im Ablauf. Braucht Teil-Formatierung im Text-Element. → **Prüfstein** (Neubau „Auslöser“), passt auch zu Dating-Sim/Mystery.
- **Standardwerte für neue Elemente selbst einstellen** (Davids Wunsch): Die Eckrundung für neue Bilder/Videos/Zufalls-Medien gibt es schon (Reiter „Projekt“, Standard 25 px). Erweitern auf alle Elemente mit Ecken (Text-Hintergrund, Button, Dialogbox, Balken …): Abschnitt „Standard für neue Elemente“ im Reiter „Projekt“, Eckrundung überall standardmäßig 25 px (wer das nicht mag, stellt 0 ein) – Pathwerk sieht von Anfang an weich aus. Später evtl. weitere Standards (Schrift, Farben) – überschneidet sich mit Stilen. → **Prüfstein**.
- **Claude-Skill „Pathwerk-Spiele bauen“** (Davids Wunsch): Ein Skill, mit dem jeder mit Claude sich Pathwerk-Spiele bauen lassen kann – Claude kennt das Projektformat (Ordner mit JSON-Dateien, IDs, Formeln, Objekte, Regeln, Kästen) und erzeugt bzw. ändert ein Projekt so, dass es sich in Pathwerk öffnen, prüfen und weiterbearbeiten lässt. Grundlage: Formatbeschreibung + Spickzettel/Handbuch, evtl. ein kleines Kommandozeilen-Werkzeug aus `packages/core` (Projekt anlegen, Seite/Element/Kasten hinzufügen, Prüfen laufen lassen), damit die Dateien immer gültig sind. → **Etappe 8**.

## Davids Idee (18.12.2026)

- **Presets / fertige Systeme zum Reinladen** (Davids Idee): Fertige Bausteine wie Charakter-Status, Ruf-System, Skillpunkte, Laden, Inventar, Aufträge, Miete … als „Preset“, das ein Entwickler mit einem Klick in sein Projekt lädt und dann anpasst. Ein Preset = Paket aus Variablen, Arten/Objekten, Regeln, Logik-Kästen, Seiten/Vorlagen, Stilen und Medien. Beim Laden: alles bekommt neue IDs, gleiche Namen werden erkannt („`ruf` gibt es schon – verwenden oder umbenennen?“), Formeln werden mit umbenannt, Rückgängig nimmt das ganze Preset zurück. Dazu „Auswahl als Preset speichern“, damit David (und später Käufer) eigene Systeme weitergeben können. Erste Presets entstehen aus dem fertigen „Auslöser“; jedes Preset passt zu einem Rezept im Handbuch bzw. einem Tutorial. → **nach dem Prüfstein**, spätestens **Etappe 8** (zusammen mit Vorlagen, Basis-Bibliothek, Lernprojekten).
