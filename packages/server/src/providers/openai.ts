/**
 * OpenAI's chat completions for the board's agent (.kiro/specs/board-openai R4.2): `POST /v1/chat/completions` with
 * `stream: true`, the same wire messages and tools as OpenRouter's, no temperature, and `reasoning_effort: "none"` when
 * tools are sent. The key goes only in the `Authorization` header; it is read when the call starts and kept nowhere
 * else. A 401 or 403 is `key_invalid`; every other failure is the provider error OpenRouter's opener gives, so no
 * message holds the key, the body or OpenAI's own text.
 */
import type { ChatEvent, ChatMessage, ChatRequest, ModelClient, ModelToolCall, ToolSpec } from '@incantly/teacher';
import { keyInvalid, toStreamError } from '../errors';
import { FallbackClient } from './fallback';
import type { ModelOpener } from './fallback';
import { requestBody } from './openrouter';
import { chatEvents, providerError, readSse, streamCut } from './sse';

export const OPENAI_URL = 'https://api.openai.com/v1';

/** How much GPT-6 Luna thinks. Chat Completions can draw only at `none`; any other level uses the Responses API. */
export const REASONING_EFFORTS = ['none', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export const reasoningEffort = (raw: unknown): ReasoningEffort | undefined =>
  typeof raw === 'string' && (REASONING_EFFORTS as readonly string[]).includes(raw) ? (raw as ReasoningEffort) : undefined;

export interface OpenAiOptions {
  /** The key for this call: the person's, else the server's. */
  readonly apiKey: () => string | undefined;
  /** The network. Default: the global `fetch`. Tests pass their own; none calls the real one. */
  readonly fetch?: typeof fetch;
  readonly baseUrl?: string;
  /** Thinking for this call. Omitted means `none`, which keeps the Chat Completions path. */
  readonly effort?: ReasoningEffort;
}

const retryAfterMs = (res: Response): number | undefined => {
  const v = Number(res.headers.get('retry-after'));
  return Number.isFinite(v) && v > 0 ? Math.min(v, 3600) * 1000 : undefined;
};

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const completeObject = (text: string): boolean => {
  if (text === '' || !text.endsWith('}')) return false;
  try {
    return isObject(JSON.parse(text));
  } catch {
    return false;
  }
};

/** Chat Completions for `none`, and for a thinking level with no tools. Tools plus thinking go to the Responses API. */
function openAiBody(model: string, request: ChatRequest, effort: ReasoningEffort): string {
  if (effort !== 'none' && request.tools.length > 0) return responsesBody(model, request, effort);
  return requestBody(model, request, { temperature: undefined, ...(effort === 'none' ? { noReasoningWithTools: true } : { reasoningEffort: effort }) });
}

const responseTool = (t: ToolSpec): unknown => ({ type: 'function', name: t.name, description: t.description, parameters: t.schema });

function responseInput(messages: readonly ChatMessage[]): unknown[] {
  const input: unknown[] = [];
  for (const m of messages) {
    if (m.role === 'user') {
      if (m.images === undefined || m.images.length === 0) input.push({ role: 'user', content: m.content });
      else {
        input.push({
          role: 'user',
          content: [
            { type: 'input_text', text: m.content },
            ...m.images.map((i) => ({ type: 'input_image', image_url: `data:${i.mime};base64,${i.data}` })),
          ],
        });
      }
    } else if (m.role === 'assistant') {
      if (m.content.trim() !== '') input.push({ role: 'assistant', content: m.content });
      for (const c of m.toolCalls ?? []) input.push({ type: 'function_call', call_id: c.id, name: c.name, arguments: c.args });
    } else {
      input.push({ type: 'function_call_output', call_id: m.toolCallId, output: m.content });
    }
  }
  return input;
}

function responsesBody(model: string, request: ChatRequest, effort: ReasoningEffort): string {
  return JSON.stringify({
    model,
    instructions: request.system,
    input: responseInput(request.messages),
    ...(request.tools.length > 0 ? { tools: request.tools.map(responseTool) } : {}),
    stream: true,
    reasoning: { effort },
  });
}

interface PendingCall {
  callId: string;
  name: string;
  args: string;
  sent: boolean;
}

/** Responses API events as the same chat events the teacher already reads. Thinking text is not part of the reply. */
async function* responseEvents(body: ReadableStream<Uint8Array>, requested: string): AsyncGenerator<ChatEvent> {
  const byItem = new Map<string, PendingCall>();
  const calls: PendingCall[] = [];
  let finished = false;
  let inputTokens = 0;
  let outputTokens = 0;
  let model = requested;
  const take = (itemId: string, callId: string, name: string): PendingCall => {
    const found = (itemId !== '' ? byItem.get(itemId) : undefined) ?? calls.find((c) => c.callId === callId && callId !== '');
    if (found !== undefined) {
      if (name !== '') found.name = name;
      if (callId !== '' && found.callId === '') found.callId = callId;
      return found;
    }
    const call: PendingCall = { callId: callId !== '' ? callId : itemId, name, args: '', sent: false };
    calls.push(call);
    if (itemId !== '') byItem.set(itemId, call);
    return call;
  };
  const emit = function* (call: PendingCall, force: boolean): Generator<ChatEvent> {
    if (call.sent || call.name === '') return;
    if (!force && !completeObject(call.args)) return;
    call.sent = true;
    const toolCall: ModelToolCall = { id: call.callId !== '' ? call.callId : 'call', name: call.name, args: call.args.trim() === '' ? '{}' : call.args };
    yield { toolCall };
  };
  for await (const item of readSse(body)) {
    if ('done' in item) {
      finished = true;
      break;
    }
    let value: unknown;
    try {
      value = JSON.parse(item.data);
    } catch {
      continue;
    }
    if (!isObject(value)) continue;
    if (value['type'] === 'error' || isObject(value['error'])) {
      yield { error: providerError(undefined) };
      return;
    }
    const type = value['type'];
    if (type === 'response.output_text.delta' && typeof value['delta'] === 'string' && value['delta'] !== '') yield { text: value['delta'] };
    if (type === 'response.output_item.added' && isObject(value['item']) && value['item']['type'] === 'function_call') {
      const added = value['item'];
      const itemId = typeof added['id'] === 'string' ? added['id'] : '';
      const callId = typeof added['call_id'] === 'string' ? added['call_id'] : '';
      const name = typeof added['name'] === 'string' ? added['name'] : '';
      const call = take(itemId, callId, name);
      if (typeof added['arguments'] === 'string' && added['arguments'] !== '') call.args = added['arguments'];
      yield* emit(call, false);
    }
    if (type === 'response.function_call_arguments.delta') {
      const itemId = typeof value['item_id'] === 'string' ? value['item_id'] : '';
      const call = take(itemId, '', '');
      if (typeof value['delta'] === 'string') call.args += value['delta'];
      yield* emit(call, false);
    }
    if (type === 'response.function_call_arguments.done') {
      const itemId = typeof value['item_id'] === 'string' ? value['item_id'] : '';
      const call = take(itemId, '', '');
      if (typeof value['arguments'] === 'string') call.args = value['arguments'];
      if (typeof value['name'] === 'string' && value['name'] !== '') call.name = value['name'];
      yield* emit(call, true);
    }
    if (type === 'response.completed' || type === 'response.incomplete') {
      finished = true;
      const response = value['response'];
      if (isObject(response)) {
        if (typeof response['model'] === 'string' && response['model'] !== '') model = response['model'];
        const usage = response['usage'];
        if (isObject(usage)) {
          if (typeof usage['input_tokens'] === 'number') inputTokens = usage['input_tokens'];
          if (typeof usage['output_tokens'] === 'number') outputTokens = usage['output_tokens'];
        }
      }
    }
  }
  if (!finished) {
    yield { error: streamCut() };
    return;
  }
  for (const call of calls) yield* emit(call, true);
  yield { done: { model, inputTokens, outputTokens } };
}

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
      const effort = options.effort ?? 'none';
      const responses = effort !== 'none' && request.tools.length > 0;
      res = await send(`${base}/${responses ? 'responses' : 'chat/completions'}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', accept: 'text/event-stream' },
        body: openAiBody(model, request, effort),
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
      const effort = options.effort ?? 'none';
      yield* effort !== 'none' && request.tools.length > 0 ? responseEvents(res.body, model) : chatEvents(res.body, model);
    } catch {
      if (!signal.aborted) yield { error: streamCut() };
    }
  };
}

/** A client for one OpenAI model, for one call: it reads `options.apiKey` when the call starts. */
export function openAiClient(model: string, options: OpenAiOptions): ModelClient {
  return new FallbackClient({ textModels: [model], visionModels: [model], open: openAiOpener(options) });
}
