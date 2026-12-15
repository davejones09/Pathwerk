export interface PathwerkApi {
  platform: string
  versions: { electron: string; chrome: string; node: string }
}

declare global {
  interface Window {
    pathwerk?: PathwerkApi
  }
}
