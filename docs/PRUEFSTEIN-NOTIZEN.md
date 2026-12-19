# Prüfstein „Auslöser“ – Notizen beim Neubau

Davids Regel (17.12.2026): Beim Neubau von „Auslöser“ wird **nichts am Code geändert**, außer es geht wirklich nicht anders. Alles, was auffällt, wird hier gesammelt – gebaut wird erst danach, gebündelt.

**Warum:** Prüfen, wie gut man um Probleme herumbauen kann – und wie gut der Spickzettel (vorläufiges Handbuch) allein reicht, denn Käufer haben keine KI zum Fragen. Käufer bekommen später auch nicht täglich Updates; sie müssen bei kleineren Problemen trotzdem weiterbauen können.

## Zeitmessung „Prolog“ (ab 17.12.2026)

**Umfang:** Startseite, Hauptmenü, Einstellungen, Studio, kleine Storyline, Büro, Kameraregal, Kamerashop, 4 Kameras, Stufe-1-Shootings, Übungsshootings, Charakterstatus, Fähigkeiten, Geld- und Rufsystem.

**Erlaubt:** KI für Bilder und zum Schreiben der Geschichte. **Nicht erlaubt:** KI fragen, wie etwas in Pathwerk geht – nur der ausgedruckte Spickzettel (jede Frage = Handbuch-Lücke, dann wird sie trotzdem beantwortet und notiert).

**Messen:** Gesamtzeit nur fürs Bauen in Pathwerk (Bilder erzeugen und Story schreiben als eigene Zeit), Zwischenzeit je Baustein, Pausen anhalten.

**Fertig, wenn:** Prolog ist von der Startseite bis zum Ende durchspielbar, „Prüfen“ ist sauber (oder jede verbliebene Meldung ist erklärt), einmal komplett mit ▶ Testen durchgespielt.

### Zwischenzeiten

| Baustein                                                                                                                                                                                                                                                        | Zeit   | Handbuch nachgeschlagen  | Bemerkung                                                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------ | -------------------------------------------------------------------- |
| Vorbereitung der Daten (Bilder, Musik, Story, Sounds, Sortierung) – außerhalb von Pathwerk                                                                                                                                                                      | 1:30 h | –                        | 17.12.2026; Bau in Pathwerk startet später bzw. am 18.12.            |
| Start Bau in Pathwerk (Prolog)                                                                                                                                                                                                                                  | –      | –                        | 18.12.2026, ca. 19:45 Uhr                                            |
| Startseite (18+-Abfrage → NSFW an/aus, ohne 18+ fehlt die Option), Hauptmenü (Musik, Einlauf-Animation), Einstellungen (Lautstärke Gesamt/Musik/Effekte/Video, Vollbild, NSFW nur nach 18+; über Kasten „Zurück“ auch aus dem Spiel erreichbar) – alles geprüft | 0:28 h | 0:28 h                   | fertig 18.12.2026, 20:15 Uhr (inkl. der Bauzeit aus der Nacht davor) |
| Storyline, erste Seite: nach 19 Min. erst Hintergrund + Einstellungs-Button (aus Vorlage) – Zeit ging an Dialog-Kasten (läuft nicht beim Betreten), abgeschnittene Dialogbox und zu kleinen Figuren-Bereich verloren                                            | 0:19 h | 0:47 h                   | 18.12.2026, 20:40 Uhr – ⚠ deutlichster Bremsklotz bisher             |
| **Prolog fertig und getestet** (Startseite, Hauptmenü, Einstellungen, Storyline/Studio/Storyline …)                                                                                                                                                             | –      | **2:48 h** (ohne Testen) | 18.12.2026, 23:55 Uhr – David: ohne Umwege/Probleme ca. die Hälfte   |

**Prüfstein Teil 1 (Prolog) abgeschlossen – 19.12.2026, 00:16 Uhr.** Umfang bewusst geändert (David): Kameraregal, Kamerashop mit 4 Kameras, Shootings, Charakterstatus und Fähigkeiten wandern in **Kapitel 1** (= Prüfstein Teil 2) – „Der Spieler soll es genießen und nicht überladen werden.“ Teil 1 hat damit vor allem Menüs, Einstellungen, Erzählung/Dialoge, Eingabefeld und Werte-Anzeige geprüft; Systeme (Objekte, Wiederholer, Inventar, Zufall, Berechnen, Bild-Stufen, Erfolge) prüft Teil 2. Claude hat den Prolog am 19.12. komplett durchgespielt (Absicherung gegen Weiterklicken hält, Eingabefeld + `{studioname}` funktionieren).

**Prüfstein Teil 2 (Kapitel 1), erster Abschnitt – 19.12.2026:** Script bis Szene 4.0 gebaut, Charakterstatus-Seite (noch nicht nutzbar), 38 Seiten, 3 abweichende Routen (laufen wieder zusammen, geben unterschiedliche Boni), Musik und Soundeffekte. **ca. 3:30 h.** David: „Mit den neuen Dialogboxen ist es ein Traum.“ / „wahnsinnig schnell“.

Je Eintrag: was passiert ist, wie David drumherum gebaut hat (Umweg), wie schlimm (⛔ blockiert · ⚠ stört · 💡 Wunsch).

## Fehler

- ✅ behoben in 0.6.15 – ⚠ 19.12.2026 (Kapitel 1): **Bei Objekten lassen sich keine anderen Kategorien anwählen** (Davids Meldung: links im Reiter „Objekte“ lässt sich keine andere Art anklicken – beim Beheben nachstellen).

- ⚠ 18.12.2026: **Beim Seitenübergang ploppen alle Elemente der neuen Seite noch einmal auf, und Texte zeigen `{geld}` statt Werten** (Davids Meldung nach dem Prolog). Von Claude im Test bestätigt (Intro_1 → Intro_2): Während des Übergangs wird die alte Seite im Modus `thumbnail` gezeichnet (`game.tsx`, `leaving`) – dort gelten weder „Sichtbar nur wenn“ noch Klick-Schritte noch `{…}`; deshalb tauchen alle Dialogboxen/Bilder der alten Seite übereinander auf und Texte zeigen `{geld}`. → Alte Seite mit ihrem letzten Spielstand im Modus `play` (ohne Animationen, ohne Klicks) zeigen.
- ⛔ 18.12.2026: **Zähler-Umweg kann sich festfahren** (David: „ganz gefährlicher Punkt, definitiv fixen – so testet kein Hobbyentwickler“; nach dem Prüfstein mit höchster Priorität: Verschwinden/Dialog beim Betreten **und** „Prüfen“ warnt vor Seiten, auf denen ein Klick-Zähler über den letzten Schritt hinauslaufen kann bzw. auf denen ab einem Wert nichts Klickbares mehr übrig ist): schnelles Weiterklicken zählt `schrittzähler` über den letzten Schritt hinaus (im Test 9) → keine Box, kein Button, Spieler steckt fest. Umweg: unsichtbarer Button „Klickbar nur wenn `schrittzähler < letzter`“. Erledigt sich mit „Verschwinden“/Dialog beim Betreten. Im Test zweimal nachgestellt: Intro_2 (nach „Umsehen“) und Intro_3.1 – sobald „Reinschauen“ erscheint, reicht ein Klick daneben, und der Button ist weg.

- ⚠ 18.12.2026 (Storyline): **Spielername in eine Figur übernehmen geht nicht.** Eingabefeld (und Schalter/Regler) bieten nur Variablen an, keine Figuren-Werte (`du.xyz`), und der Figuren-Name ist fester Text – `{…}` wird dort nicht ausgewertet (`characterName` ohne `renderTemplate`). Umweg: Variable `spielername` (Text) per Eingabefeld, in Dialogtexten `{spielername}`; in der Dialogbox „Name“ ausschalten und einen Text `{spielername}` darüberlegen. → Nach dem Prüfstein: Figuren-Name darf `{…}` enthalten (z. B. `{spielername}`), „Stellt ein“ bietet auch Figuren- und Objekt-Werte (änderbare) an.

- ⛔ 18.12.2026: **Ein kaputter Platzhalter macht den ganzen Text roh.** Davids Text „{datum, wochentag} / Konto: {geld} / Ruf: {ruf}“ zeigt im Spiel alles als Text, weil `{datum, wochentag}` keine gültige Formel ist (`renderTemplate` gibt bei Zerlegungsfehler den ganzen Text unverändert zurück). Auch die Verwendung zählt dann 0× gelesen für `geld`/`ruf`. → Jeder Platzhalter einzeln auswerten (kaputter = „⚠“, Rest funktioniert), Text-Feld im Editor prüft `{…}` beim Tippen wie das Formelfeld (rot + „Meintest du …?“), „Prüfen“ meldet kaputte Platzhalter in Texten. Spickzettel: mehrere Werte = mehrere `{…}`, z. B. `{wochentag}, {datum}`.

- ⚠ 18.12.2026: **Vorschau (F5) zeigt `{geld}` als Text und Text-Buttons reagieren nicht** – David hielt Variablen und Text-Buttons für kaputt. Ursache (vermutlich): die Vorschau (`PreviewDialog.tsx`) gibt keine `env` mit → `displayText` füllt nichts; Klicks zeigen nur den Hinweis-Toast. Nur ▶ Testen spielt wirklich. → Vorschau soll `{…}` mit Startwerten füllen (wie Wiederholer/Diagramme schon), Text-Buttons wie Buttons behandeln (Hinweis „In der Vorschau führen Buttons nirgends hin – ▶ Testen“), sichtbarer Hinweis oben „Vorschau – Werte = Startwerte“.

- ⛔ 18.12.2026 (Storyline): **Im Editor ausgeblendete Elemente (Auge in der Ebenenliste) fehlen auch im Spiel.** David hat Dialogboxen zum Bauen ausgeblendet und lange gesucht, warum sie im Spiel nicht kommen. Ursache: `element.hidden` wirkt im Player (`render.tsx` `display: none`) und in `flow.ts` (`isElementVisible`). → „Ausblenden“ nur im Editor wirken lassen (Spiel, Test, Export ignorieren es; fürs Spiel gibt es „Sichtbar nur wenn“). Bis dahin mindestens: „Prüfen“ warnt bei ausgeblendeten Elementen, Test-Fenster zeigt Hinweis. Vorhandene Projekte: beim Umstellen klären, ob jemand „ausgeblendet“ bewusst fürs Spiel benutzt (dann per Migration in `visibleIf: falsch` umwandeln?).

- ⚠ 18.12.2026: **Pathwerk-Intro läuft auch bei „Ab dieser Seite testen“** – nervt beim schnellen Testen. Umweg: Klick/Esc überspringt. → Intro bei „Ab dieser Seite testen“ weglassen (Vorschlag: im Test-Fenster nur bei ▶ Testen ab Spielstart, im Export immer).
- 💡 18.12.2026: Den Zähler-Umweg (unsichtbarer Button + `schritt`) hätte David selbst gefunden, ein Käufer vermutlich nicht.

- ⚠ 18.12.2026 (Figuren anlegen): **Unterer Bereich (Reiter Medien/Variablen/Regeln/Figuren/Objekte/Erfolge/Kalender) ist fest 260 px hoch** und lässt sich nicht vergrößern (`app.css` `.editor { grid-template-rows: 1fr 260px }`). Figuren-Bearbeitung viel zu eng. Kein Umweg. → Trennlinie zum Ziehen (Höhe merken), Doppelklick = groß/klein, evtl. Reiter als eigenes Fenster bzw. „Vollbild“-Knopf für den Bereich.

- ⚠ 18.12.2026 (Storyline): **Langer Text in der Dialogbox wird abgeschnitten.** Umweg: Box größer ziehen bzw. Schrift kleiner. → Lösung nach dem Prüfstein: Box wächst mit (wie Texte, nach oben, wenn sie unten verankert ist), dazu Hinweis im Editor/„Prüfen“, wenn eine Zeile in irgendeiner Sprache nicht passt; als Rückfall Bildlauf in der Box. Gleiches beim Dialog-Kasten (Overlay) prüfen.

- ⚠ Veraltete Hilfetexte (gefunden beim Nachschlagen 17.12.2026): `inspector.videoHint` („Musik und Ton steuerst du ab Etappe 5“) und `help.mediaKind` („… ab Etappe 5 extra gesteuert“) – Etappe 5 ist längst da. Nach dem Prüfstein korrigieren.

## Umwege, die gut funktioniert haben

- ✅ 19.12.2026 (Kapitel 1): **Frühere Entscheidung später wieder aufgreifen** – Ja/Nein-Variablen `fenster` und `glühlampe`, auf einer einzigen Seite Texte und Bilder beider Varianten übereinander, jeweils „Sichtbar nur wenn `fenster`“ bzw. „`glühlampe`“. Brandes’ Bild 24 zeigt so den Hocker so, wie der Spieler ihn fotografiert hat. → Rezept für den Spickzettel.

- ✅ 18.12.2026: **Kapitel als Tabs** im Ablauf funktionieren gut – Startseite, Hauptmenü, Einstellungen im Kapitel „Hauptseiten“, die Story im Kapitel „Prolog“ (Davids Rückmeldung: „hat super funktioniert“).

- ✅ 18.12.2026 (Storyline): **Bildwechsel mit Überblenden innerhalb einer Seite** – Bilder nicht als Hintergrund, sondern als Bild-Elemente mit „Sichtbar nur wenn `schrittzähler = n`“ + „Erscheinen: Einblenden“. Mit dem Schrittzähler wechseln Bild und Dialog gemeinsam, das neue Bild blendet über das alte. (Ein echtes Ausblenden des alten fehlt noch, s. „Verschwinden“.) → Gutes Rezept für den Spickzettel („Bildergeschichte auf einer Seite“).

- ⚠ 18.12.2026 (Storyline): **„Erscheinen beim Klick“ lässt das Vorige stehen** – bei Dialogboxen nacheinander bleibt die alte Box sichtbar. Umweg: Variable `schritt` (Zahl), unsichtbarer Button über die ganze Seite (Aktion `schritt += 1`, kein Ziel), Dialogboxen „Sichtbar nur wenn `schritt = 1`“, „`= 2`“ …; Zurücksetzen per Regel „Seite betreten → `schritt = 0`“. → Nach dem Prüfstein: „Verschwinden“ wie „Erscheinen“ (beim Klick Nr. …, mit Animation), bzw. Dialog-Kasten beim Betreten (s. o.).
  - Stolperfalle beim Umbau: Die Boxen hatten noch „Erscheinen: beim Klick“ und tauchten deshalb trotz `schritt` nicht auf (Button-Klicks zählen nicht als Seiten-Klick). → Editor-Hinweis, wenn ein Element „beim Klick“ erscheinen soll, die Seite aber keine Klickfläche frei hat bzw. Prüfen-Warnung.

- ⚠ 18.12.2026 (Storyline): **Dialog beim Betreten einer Seite** geht nicht – der Kasten „Dialog“ läuft nur, wenn ein Button/Kasten durch ihn hindurchführt, und Regeln können nur auf Seiten springen, nicht auf Kästen. Umweg: Dialogbox-Elemente (Figur auf die Seite ziehen) je Zeile übereinander + „Erscheinen: beim Klick“ Nr. 1, 2, 3 …, Antworten als Buttons mit der letzten Klick-Nr. Bzw. Button → Kasten „Dialog“ → „Weiter“ → Seite (Dialog läuft dann aber noch über der alten Seite). → Nach dem Prüfstein: Seiten-Eigenschaft „Beim Betreten: Logik-Kasten starten“ (bzw. Regel „danach zu …“ auch auf Kästen), Dialog-Kasten auf der neuen Seite.

## Wünsche

- 19.12.2026 (Kapitel 1, Seite 3.4): **Beim erneuten Betreten Dialog überspringen.** 3.4 → 3.5/3.6 → „Zurück“ → 3.4 spielt alle Dialogzeilen wieder von vorn ab, und die Klick-Schritte lassen sich nicht vorspulen. Umweg: Ja/Nein-Variable (z. B. `leine_gesehen`), Dialogbox + Buttons mit Klick-Nr. nur `nicht leine_gesehen`, zweiter Satz Buttons „beim Betreten“ nur `leine_gesehen`. → Seiten-Einstellung „Beim erneuten Betreten: Text überspringen **bis Klick Nr. …**“ (Davids Präzisierung: nicht alles überspringen, sonst geht Wichtiges verloren – der Entwickler legt fest, ab welcher Stelle es beim Wiederkommen weitergeht; ggf. als Formel).

- 19.12.2026: **Neue Seiten im Ablauf im Sichtfeld anlegen** – wird eine Seite in der Ablauf-Ansicht erstellt, soll sie dort erscheinen, wo man gerade hinschaut (wie Logik-Kästen), nicht irgendwo im Raster.

- 18.12.2026: **Sound- und Musik-Auswahl wie die Bildauswahl** – heute nur eine Namensliste. Gewünscht: Suche + Ordner-Filter (wie `AssetPicker` bei Bildern) und **Vorhören** (▶ neben jedem Eintrag, Klick nochmal = Stopp, Länge anzeigen). Gilt für Klicksound, Aktion „Sound abspielen“, Stimmgeräusch, Erfolgs-Ton und die Playlist (Musik), dort mit Mehrfachauswahl.

- 18.12.2026 (Storyline): **Timer / Verschwinden nach Zeit** – Bild soll erscheinen und nach einer Zeit wieder verschwinden, mit Ein- und Ausblenden. Heute geht nur Erscheinen mit Verzögerung (max. 10 s) + Einblenden. Es fehlen: „Verschwinden“ (nach Zeit / beim Klick Nr. …, mit Ausblenden) und der in CLAUDE.md Abschnitt 6 geplante Logik-Kasten **„Warten“** (nie gebaut). Umweg: kurzes Vollbild-Video (Aktion/Kasten „Video abspielen“), das sich nach dem Ende selbst ausblendet.

- 18.12.2026: **„Neu anlegen“ direkt im Feld „Stellt ein“** (Schalter, Schieberegler, Eingabefeld): kleines Fenster mit Name, Startwert (bei Zahl auch Min/Max), „Anlegen“ → Variable wird im Reiter „Variablen“ erzeugt und sofort am Element eingestellt. Ein Rückgängig nimmt beides zurück. Weniger Menüwechsel. Gleiches Muster später auch an anderen Stellen, wo Variablen gewählt werden (Berechnen „Ergebnis in“, Werte ändern …).
- 18.12.2026: **Reiter „Variablen“: „+ Neu“ immer sichtbar** – Knopf (und Suche) oben fest stehen lassen, die Liste scrollt darunter. Heute muss man bei langen Listen hoch- und wieder runterscrollen.
- 18.12.2026: **Variablen in Gruppen/Tabs** (z. B. Charakter, Fähigkeiten, Geld & Ruf, Einstellungen, Story): Tab-Leiste über der Liste wie bei den Kapiteln, „Alle“-Tab, Variablen per Ziehen oder Auswahl in eine Gruppe, neue Variable landet im offenen Tab. Rein zur Ordnung – Formeln bleiben bei `name`. Gleiches Muster prüfen für Objekte, Figuren, Regeln, Erfolge.

## Handbuch-Lücken

Stellen, an denen der ausgedruckte Spickzettel nicht gereicht hat (fehlt, unklar, falsch).

- 17.12.2026 (David beim Durchblättern, vor dem Bauen): **Musik hinzufügen** fehlt im Spickzettel (Import als Musik, Seiten-Eigenschaften „Musik“, Aktion „Musik“). → im Spickzettel nachgetragen.
- 17.12.2026: **Speichern/Laden** und **Spiel beenden** stehen nirgends – gibt es noch nicht (Spielstände, Speicherplatz-Liste, Beenden kommen mit Etappe 7). ⚠ Für den Prolog: Umweg = Button „Hauptmenü“; Speichern/Laden-Seiten nur als Attrappe bauen. → im Spickzettel als „Noch nicht da“ vermerkt.
- 18.12.2026 (Prolog, Einstellungsmenü): David wollte per **Schalter** „NSFW an/aus“ einstellen und dachte, der Schalter kann nur fertige Einstellungen (Vollbild …). Geht aber mit eigener Variable der Art **Ja/Nein** – erscheint dann unter „Stellt ein“. Weder Spickzettel noch Inspektor sagen das. → Spickzettel ergänzen; Auswahl „Stellt ein“ ohne passende Variable: Hinweis „Eigene Ja/Nein-Variable anlegen …“ bzw. Knopf „+ Neue Variable“ direkt im Feld.

## Plan „Prüfstein-Reparaturen“ (19.12.2026)

**Gebaut (0.6.14):** Dialogbox mit weiteren Zeilen (Klick = nächste Zeile, danach Schluss → kein Festfahren) + „Verschwindet beim Klick Nr.“ (Davids Wunsch für Boxen untereinander). Rest folgt nach Mittwoch.

Davids Reihenfolge (19.12.2026): **Dialoge auf der Seite zuerst**, „Auge nur im Editor“ nachrangig (für ihn bekannt). Davids Nutzungsvolumen ist knapp (74 % verbraucht bis Mittwoch) – in kleinen Teilen bauen, nach jedem Teil Meldung.

1. **Dialoge auf der Seite:** Seiten-Einstellung „Beim Betreten: Logik-Kasten starten“ (Dialog-Kasten läuft auf der neuen Seite), „Verschwinden“ (beim Klick Nr. / nach Zeit, mit Ausblenden), Logik-Kasten „Warten“, Dialogbox wächst mit.
2. Festfahren-Schutz (Warnung im Test-Fenster + „Prüfen“), Platzhalter einzeln auswerten + Prüfung beim Tippen.
3. Seitenübergang (alte Seite im Spielzustand), unterer Bereich vergrößerbar, kein Intro bei „Ab dieser Seite testen“, Vorschau mit Startwerten.
4. Auge nur im Editor.
5. Paket B (Komfort): „+ Neu anlegen“ im Feld „Stellt ein“ (+ Figuren-/Objekt-Werte), Figuren-Name mit `{…}`, Variablen-Reiter fester Knopf + Tabs, Sound-/Musik-Auswahl mit Vorhören, veraltete Hilfetexte, Spickzettel.
