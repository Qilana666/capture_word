/// <reference types="vite/client" />

declare module '*.png' {
  const src: string
  export default src
}
declare module '*.jpg' {
  const src: string
  export default src
}
declare module '*.svg' {
  const src: string
  export default src
}

interface ImportMetaEnv {
  readonly VITE_MIMO_API_ENDPOINT: string
  readonly VITE_MIMO_API_KEY: string
  readonly VITE_MIMO_TTS_MODEL?: string
  readonly VITE_MIMO_TTS_VOICE?: string
  readonly VITE_MIMO_TTS_FORMAT?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
