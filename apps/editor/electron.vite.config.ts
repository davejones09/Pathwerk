import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

// Der Kern liegt als TypeScript-Quelltext vor und muss deshalb mitgebündelt werden
const bundleCore = { externalizeDeps: { exclude: ['@pathwerk/core'] } }

export default defineConfig({
  main: { build: bundleCore },
  preload: { build: bundleCore },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    build: {
      rollupOptions: { input: resolve(__dirname, 'src/renderer/index.html') },
    },
    plugins: [react()],
  },
})
