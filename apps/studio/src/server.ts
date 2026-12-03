/**
 * The studio and `@incantly/server` (server design 8, R7.2): the dev server proxies `/v1` to the server, so the browser
 * makes same-origin calls. At start the studio asks `GET /v1/health`; where the server answers and a model is ready, the
 * studio's AI uses it, and otherwise nothing changes (Tiptap shows `ai_unavailable`).
 */

import { apiUrl } from './api-base';

/** How long the probe waits before the studio goes on without the server. */
export const PROBE_MS = 1500;

/** What the studio reads of `/v1/health`. */
export interface ServerHealth {
  readonly provider: string;
  /** A model endpoint can answer (a key is set). */
  readonly ready: boolean;
  /** The OpenAI models the board's agent may use, and whether the server has its own key (.kiro/specs/board-openai R4.4). */
  readonly openai?: { readonly models: readonly { readonly id: string; readonly label: string }[]; readonly keySet: boolean };
}

/** The `openai` part of a health answer, or undefined when it is missing or not that shape. */
function openaiOf(v: unknown): ServerHealth['openai'] {
  if (typeof v !== 'object' || v === null) return undefined;
  const { models, keySet } = v as { models?: unknown; keySet?: unknown };
  if (!Array.isArray(models)) return undefined;
  const list = models.flatMap((m: unknown) => {
    const { id, label } = (typeof m === 'object' && m !== null ? m : {}) as { id?: unknown; label?: unknown };
    return typeof id === 'string' && id !== '' ? [{ id, label: typeof label === 'string' && label !== '' ? label : id }] : [];
  });
  return { models: list, keySet: keySet === true };
}

/** The health of the server at this origin, or `undefined` when it does not answer. Never throws. */
export async function probeServer(fetchImpl: typeof fetch = (input, init) => fetch(input, init), timeoutMs: number = PROBE_MS): Promise<ServerHealth | undefined> {
  try {
    const res = await fetchImpl(apiUrl('/v1/health'), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return undefined;
    const body = (await res.json()) as { ok?: unknown; provider?: unknown; ready?: unknown; openai?: unknown };
    if (body.ok !== true) return undefined;
    const openai = openaiOf(body.openai);
    return { provider: typeof body.provider === 'string' ? body.provider : 'unknown', ready: body.ready === true, ...(openai !== undefined ? { openai } : {}) };
  } catch {
    return undefined;
  }
}
