/**
 * The server the studio talks to (server design 8). In development the studio and the server share an origin and Vite
 * passes `/v1` on, so the base is empty. Deployed apart, the build reads `VITE_API_BASE` (a Vercel environment
 * variable, for example `https://incantly-server.vercel.app`) and every call goes to that server.
 */
const configured = import.meta.env.VITE_API_BASE;
export const API_BASE = typeof configured === 'string' ? configured.trim().replace(/\/+$/, '') : '';

/** The full address of a server path (`/v1/health`). */
export const apiUrl = (path: string): string => `${API_BASE}${path}`;
