/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The deployed server's origin, empty in development where the Vite proxy passes `/v1` on. */
  readonly VITE_API_BASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
