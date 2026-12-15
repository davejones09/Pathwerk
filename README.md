# Pathwerk

Interaktive Spiele und Geschichten bauen – ganz ohne Programmieren.
Seiten gestalten wie in PowerPoint, Seiten im Node-Editor verbinden, als Web-Spiel oder Desktop-App exportieren.

> Stand: **Etappe 0 · Grundgerüst** – siehe [`CLAUDE.md`](CLAUDE.md) für Plan, Regeln und aktuellen Stand.

## Pathwerk starten (Windows)

Einmalig vorbereiten:

1. **Node.js** (Version „LTS“) von [nodejs.org](https://nodejs.org) installieren und den PC neu starten.
2. **GitHub Desktop** installieren, anmelden und dieses Repo klonen: _File → Clone repository → Pathwerk_.

Starten:

1. In GitHub Desktop: _Repository → Open in Command Prompt_ (öffnet ein schwarzes Fenster im Projektordner).
2. Beim ersten Mal (und nach jedem Update) eintippen und Enter drücken:
   ```
   npm install
   ```
3. Pathwerk starten:
   ```
   npm run dev
   ```
4. Beenden: Pathwerk-Fenster schließen, im schwarzen Fenster `Strg + C`.

## Befehle für die Entwicklung

| Befehl              | Was er macht                                     |
| ------------------- | ------------------------------------------------ |
| `npm run dev`       | Pathwerk im Entwicklungsmodus starten            |
| `npm run build`     | Pathwerk fertig bauen (Ordner `apps/editor/out`) |
| `npm test`          | Automatische Tests der Logik                     |
| `npm run test:e2e`  | Automatischer Test der Oberfläche (Electron)     |
| `npm run lint`      | Code auf Fehler prüfen                           |
| `npm run typecheck` | Typen prüfen                                     |
| `npm run format`    | Code einheitlich formatieren                     |

## Aufbau

```
apps/editor/      Pathwerk-Oberfläche (Electron + React)
packages/core/    Datenmodell, Formelsprache, Spiellogik (ohne Oberfläche)
packages/player/  Spielt Projekte ab (Vorschau, Web, Desktop)
docs/IDEEN.md     Ideen für später
```
