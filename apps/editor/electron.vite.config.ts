import { execSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

// Der Kern liegt als TypeScript-Quelltext vor und muss deshalb mitgebündelt werden
const bundleCore = { externalizeDeps: { exclude: ['@pathwerk/core'] } }

/**
 * Git-Stand ohne Git-Programm lesen (auf Davids PC ist `git` nicht im Pfad, GitHub Desktop
 * bringt sein eigenes mit): `.git/HEAD` → Zweig → Commit. Zeitpunkt = wann dieser Stand
 * geholt bzw. erstellt wurde (Änderungszeit der Zweig-Datei).
 */
function readGitFiles(): { commit: string; date: string } | null {
  try {
    const gitDir = resolve(__dirname, '../../.git')
    const head = readFileSync(resolve(gitDir, 'HEAD'), 'utf8').trim()
    if (!head.startsWith('ref:')) return { commit: head.slice(0, 7), date: '' }
    const ref = head.slice(4).trim()
    const refFile = resolve(gitDir, ref)
    if (existsSync(refFile))
      return {
        commit: readFileSync(refFile, 'utf8').trim().slice(0, 7),
        date: statSync(refFile).mtime.toISOString(),
      }
    // Zweig steht nur in packed-refs
    const packed = readFileSync(resolve(gitDir, 'packed-refs'), 'utf8')
    const line = packed.split('\n').find((l) => l.trim().endsWith(` ${ref}`))
    return line ? { commit: line.slice(0, 7), date: '' } : null
  } catch {
    return null
  }
}

/** Versionsstand für die Anzeige unten in Pathwerk: Version · Git-Stand · Zeitpunkt */
function buildInfo(): { version: string; commit: string; date: string } {
  const version = (
    JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8')) as {
      version: string
    }
  ).version
  let commit = ''
  let date = ''
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: __dirname, stdio: 'pipe' })
      .toString()
      .trim()
    date = execSync('git log -1 --format=%cI', { cwd: __dirname, stdio: 'pipe' }).toString().trim()
    const dirty = execSync('git status --porcelain', { cwd: __dirname, stdio: 'pipe' })
      .toString()
      .trim()
    if (dirty) commit += '+'
  } catch {
    // Kein Git-Programm – Stand direkt aus dem .git-Ordner lesen
    const files = readGitFiles()
    if (files) {
      commit = files.commit
      date = files.date
    }
  }
  return { version, commit, date: date || new Date().toISOString() }
}

const info = JSON.stringify(buildInfo())

export default defineConfig({
  main: { build: bundleCore },
  preload: { build: bundleCore },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    build: {
      rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') },
    },
    plugins: [react()],
    define: { __PATHWERK_BUILD__: info },
  },
})
