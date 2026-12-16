import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

// Der Kern liegt als TypeScript-Quelltext vor und muss deshalb mitgebündelt werden
const bundleCore = { externalizeDeps: { exclude: ['@pathwerk/core'] } }

/** Versionsstand für die Anzeige unten in Pathwerk: Version · Git-Stand · Zeitpunkt des Starts/Builds */
function buildInfo(): { version: string; commit: string; date: string } {
  const version = (
    JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8')) as {
      version: string
    }
  ).version
  let commit = ''
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: __dirname }).toString().trim()
    const dirty = execSync('git status --porcelain', { cwd: __dirname }).toString().trim()
    if (dirty) commit += '+'
  } catch {
    // kein Git vorhanden (z. B. im fertigen Programm) – dann nur die Version
  }
  return { version, commit, date: new Date().toISOString() }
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
