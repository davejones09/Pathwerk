import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { toProjectJson } from '@pathwerk/core'
import type { RecentProject } from '../preload/api'
import { pathExists } from './project-store'

/**
 * Was sich Pathwerk zwischen zwei Starts merkt (nicht Teil eines Projekts):
 * zuletzt genutzter Ordner und die Liste der zuletzt geöffneten Projekte.
 */
export interface AppState {
  lastFolder: string | null
  recent: Omit<RecentProject, 'exists'>[]
}

const MAX_RECENT = 8
const EMPTY: AppState = { lastFolder: null, recent: [] }

export class AppStateStore {
  private state: AppState = EMPTY
  private readonly file: string

  constructor(userDataDir: string) {
    this.file = join(userDataDir, 'pathwerk-zustand.json')
  }

  async load(): Promise<void> {
    try {
      const data = JSON.parse(await readFile(this.file, 'utf8')) as Partial<AppState>
      this.state = {
        lastFolder: typeof data.lastFolder === 'string' ? data.lastFolder : null,
        recent: Array.isArray(data.recent) ? data.recent.slice(0, MAX_RECENT) : [],
      }
    } catch {
      this.state = EMPTY
    }
  }

  get lastFolder(): string | null {
    return this.state.lastFolder
  }

  async recentWithStatus(): Promise<RecentProject[]> {
    return Promise.all(
      this.state.recent.map(async (r) => ({
        ...r,
        exists: await pathExists(join(r.path, 'projekt.json')),
      })),
    )
  }

  async setLastFolder(folder: string): Promise<void> {
    this.state = { ...this.state, lastFolder: folder }
    await this.persist()
  }

  async addRecent(path: string, name: string): Promise<void> {
    const others = this.state.recent.filter((r) => r.path !== path)
    const entry = { path, name, openedAt: new Date().toISOString() }
    this.state = { ...this.state, recent: [entry, ...others].slice(0, MAX_RECENT) }
    await this.persist()
  }

  async removeRecent(path: string): Promise<void> {
    this.state = { ...this.state, recent: this.state.recent.filter((r) => r.path !== path) }
    await this.persist()
  }

  private async persist(): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true })
    await writeFile(this.file, toProjectJson(this.state), 'utf8')
  }
}
