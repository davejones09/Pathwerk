// CSS-Dateien als Seiteneffekt-Import (Schriften)
declare module '*.css'

// Mitgelieferte Dateien (z. B. das Pathwerk-Intro) als Adresse importieren
declare module '*.mp4?url' {
  const url: string
  export default url
}
