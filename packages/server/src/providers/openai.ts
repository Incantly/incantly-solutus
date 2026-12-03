/**
 * OpenAI's chat completions for the board's agent (.kiro/specs/board-openai R4.2): `POST /v1/chat/completions` with
 * `stream: true`, the same wire messages and tools as OpenRouter's, no temperature, and `reasoning_effort: "none"` when
 * tools are sent. The key goes only in the `Authorization` header; it is read when the call starts and kept nowhere
 * else. A 401 or 403 is `key_invalid`; every other failure is the provider error OpenRouter's opener gives, so no
 * message holds the key, the body or OpenAI's own text.
 */
import type { ChatEvent, ModelClient } from '@incantly/teacher';
import { keyInvalid, toStreamError } from '../errors';
import { FallbackClient } from './fallback';
import type { ModelOpener } from './fallback';
import { requestBody } from './openrouter';
import { chatEvents, providerError, streamCut } from './sse';

export const OPENAI_URL = 'https://api.openai.com/v1';

export interface OpenAiOptions {
  /** The key for this call: the person's, else the server's. */
  readonly apiKey: () => string | undefined;
  /** The network. Default: the global `fetch`. Tests pass their own; none calls the real one. */
  readonly fetch?: typeof fetch;
  readonly baseUrl?: string;
}

const retryAfterMs = (res: Response): number | undefined => {
  const v = Number(res.headers.get('retry-after'));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 3600) * 1000 : undefined;
};

/** The opener of one OpenAI model: its stream as `ChatEvent`s, with errors as events and never as throws. */
export function openAiOpener(options: OpenAiOptions): ModelOpener {
  const base = (options.baseUrl ?? OPENAI_URL).replace(/\/+$/, '');
  return async function* open(model, request, signal): AsyncGenerator<ChatEvent> {
    const key = options.apiKey();
    if (key === undefined || key === '') {
      yield { error: toStreamError(keyInvalid()) };
      return;
    }
    let res: Response;
    try {
      const send = options.fetch ?? ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => fetch(input, init));
      res = await send(`${base}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'text/event-stream' },
        body: requestBody(model, request, { temperature: undefined, noReasoningWithTools: true }),
        signal,
      });
    } catch {
      if (!signal.aborted) yield { error: providerError(undefined) };
      return;
    }
    if (!res.ok) {
      try {
        await res.body?.cancel();
      } catch {
        // the body was already closed
      }
      yield { error: res.status === 401 || res.status === 403 ? toStreamError(keyInvalid()) : providerError(res.status, retryAfterMs(res)) };
      return;
    }
    if (res.body === null) {
      yield { error: providerError(undefined) };
      return;
    }
    try {
      yield* chatEvents(res.body, model);
    } catch {
      if (!signal.aborted) yield { error: streamCut() };
    }
  };
}

/** A client for one OpenAI model, for one call: it reads `options.apiKey` when the call starts. */
export function openAiClient(model: string, options: OpenAiOptions): ModelClient {
  return new FallbackClient({ textModels: [model], visionModels: [model], open: openAiOpener(options) });
}
