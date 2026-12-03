/**
 * The board's agent on OpenAI (.kiro/specs/board-openai R1, R3, R4): `POST /v1/board/ask` with `model`, the person's key
 * in `x-openai-key` or the server's `OPENAI_API_KEY`. Two fake networks stand in for OpenRouter and OpenAI; nothing
 * leaves the machine.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { httpAgentTransport } from '@incantly/board';
import type { BoardAgentRequest } from '@incantly/board';
import { clientFor, createLog, readSettings } from '../../src/index';
import type { EnvLike, LogFn } from '../../src/index';
import { requestBody } from '../../src/providers/openrouter';
import { SECRET_KEY, ask, makeClock, settingsOf, start } from './helpers';
import type { Running } from './helpers';
import { FakeFetch, collect, status } from './r2-helpers';
import { ARROW, FIGURE, actionsIn, boardOnce, circle, errorIn, says, talk } from './board-helpers';

const PERSON_KEY = 'sk-proj-PERSONONLY0123456789abcdefWXYZ';
const SERVER_KEY = 'sk-proj-SERVERONLY0123456789abcdef9876';

const running: Running[] = [];
afterEach(async () => {
  while (running.length > 0) await running.pop()?.close();
});

interface Two {
  readonly url: string;
  readonly port: number;
  /** OpenRouter's network (the free models). */
  readonly free: FakeFetch;
  /** OpenAI's network. */
  readonly openai: FakeFetch;
  readonly logs: string[];
}

async function boot(env: EnvLike = {}, openaiAnswers = boardOnce([{ op: 'write', text: 'from luna', at: 'free' }])): Promise<Two> {
  const full: EnvLike = { OPENROUTER_API_KEY: SECRET_KEY, ...env };
  const settings = settingsOf(full);
  const clock = makeClock();
  const free = new FakeFetch(() => says('free answer'));
  const openai = new FakeFetch(openaiAnswers);
  const client = clientFor(settings, { fetch: free.fetch, now: clock.now });
  const logs: string[] = [];
  const log: LogFn = createLog({ write: (s) => logs.push(s) }, clock.now);
  const run = await start(full, { ...(client !== undefined ? { client } : {}), log, now: clock.now, openaiFetch: openai.fetch });
  running.push(run);
  return { url: `http://127.0.0.1:${run.port}`, port: run.port, free, openai, logs };
}

const luna = { model: { provider: 'openai', id: 'gpt-6-luna' } };

/** The board's own transport, with the extras the studio adds. */
const send = (b: Two, request: Record<string, unknown>, headers: Record<string, string> = {}) =>
  collect(httpAgentTransport(b.url, undefined, () => ({ headers }))(request as unknown as BoardAgentRequest, new AbortController().signal));

describe('settings (R1.2)', () => {
  it('offers GPT-6 Luna only by default, with no server key', () => {
    const s = settingsOf({});
    expect(s.openaiModels).toEqual([{ id: 'gpt-6-luna', label: 'GPT-6 Luna' }]);
    expect(s.openaiKeySet).toBe(false);
    expect(s.secrets.openai()).toBeUndefined();
  });

  it('a host may list more models, and set its own key; neither list needs :free', () => {
    const s = settingsOf({ OPENAI_MODELS: 'gpt-6-luna, gpt-6.2-sol, my-model', OPENAI_API_KEY: SERVER_KEY });
    expect(s.openaiModels.map((m) => m.id)).toEqual(['gpt-6-luna', 'gpt-6.2-sol', 'my-model']);
    expect(s.openaiModels[1]?.label).toBe('GPT-6.2 Sol');
    expect(s.openaiModels[2]?.label).toBe('my-model');
    expect(s.openaiKeySet).toBe(true);
    expect(JSON.stringify(s)).not.toContain(SERVER_KEY);
  });

  it('a bad id stops the start with config_invalid', () => {
    const r = readSettings({ OPENAI_MODELS: 'gpt 6 luna' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe('config_invalid');
  });
});

describe('the wire body (R4.2)', () => {
  const request = { system: 'sys', messages: [{ role: 'user' as const, content: 'hi' }], tools: [{ name: 'board', description: 'd', schema: { type: 'object' } }] };

  it('OpenRouter keeps its temperature and sends no reasoning effort', () => {
    const body = JSON.parse(requestBody('m:free', request as never)) as Record<string, unknown>;
    expect(body['temperature']).toBe(0.2);
    expect(body).not.toHaveProperty('reasoning_effort');
  });

  it('OpenAI sends no temperature, and reasoning_effort none only with tools', () => {
    const withTools = JSON.parse(requestBody('gpt-6-luna', request as never, { temperature: undefined, noReasoningWithTools: true })) as Record<string, unknown>;
    expect(withTools).not.toHaveProperty('temperature');
    expect(withTools['reasoning_effort']).toBe('none');
    const noTools = JSON.parse(requestBody('gpt-6-luna', { ...request, tools: [] } as never, { temperature: undefined, noReasoningWithTools: true })) as Record<string, unknown>;
    expect(noTools).not.toHaveProperty('reasoning_effort');
  });
});

describe('POST /v1/board/ask on OpenAI (R3, R4)', () => {
  it('with the person\'s key: one call to OpenAI chat completions, the key only in Authorization, the board gets the actions', async () => {
    const b = await boot();
    const evs = await send(b, { ...circle(), ...luna }, { 'x-openai-key': PERSON_KEY });
    expect(errorIn(evs)).toBeUndefined();
    expect(actionsIn(evs).map((a) => a['text'])).toContain('from luna');
    expect(b.free.calls).toHaveLength(0);
    const first = b.openai.calls[0];
    expect(first?.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(first?.method).toBe('POST');
    expect(first?.headers['authorization']).toBe(`Bearer ${PERSON_KEY}`);
    expect(first?.json['model']).toBe('gpt-6-luna');
    expect(first?.json['stream']).toBe(true);
    expect(first?.json['reasoning_effort']).toBe('none');
    expect(first?.json).not.toHaveProperty('temperature');
    for (const c of b.openai.calls) expect(c.bodyText).not.toContain(PERSON_KEY);
    expect(b.logs.join('\n')).not.toContain(PERSON_KEY);
  });

  it('a picture goes to the same model as an image part (Luna reads pictures)', async () => {
    const b = await boot({}, boardOnce([FIGURE, ARROW]));
    const picture = `data:image/png;base64,${Buffer.from(pngBytes()).toString('base64')}`;
    await send(b, { ...circle({ picture }), ...luna }, { 'x-openai-key': PERSON_KEY });
    const parts = JSON.stringify(b.openai.calls[0]?.json['messages']);
    expect(b.openai.calls[0]?.json['model']).toBe('gpt-6-luna');
    expect(parts).toContain('image_url');
  });

  it('with no key from the person, the server\'s own key is used; the person\'s wins when both are there', async () => {
    const b = await boot({ OPENAI_API_KEY: SERVER_KEY });
    await send(b, { ...talk(), ...luna });
    expect(b.openai.calls[0]?.headers['authorization']).toBe(`Bearer ${SERVER_KEY}`);
    await send(b, { ...talk(), ...luna }, { 'x-openai-key': PERSON_KEY });
    expect(b.openai.calls.at(-1)?.headers['authorization']).toBe(`Bearer ${PERSON_KEY}`);
  });

  it('no key anywhere is key_missing, before any call', async () => {
    const b = await boot();
    const evs = await send(b, { ...talk(), ...luna });
    expect(errorIn(evs)).toEqual({ kind: 'key_missing', message: 'Add your OpenAI key in Settings → AI.' });
    expect(b.openai.calls).toHaveLength(0);
  });

  it('a key OpenAI refuses (401, 403) is key_invalid, and no message holds the key', async () => {
    for (const code of [401, 403]) {
      const b = await boot({}, () => status(code, {}, `{"error":{"message":"Incorrect API key provided: ${PERSON_KEY}"}}`));
      const evs = await send(b, { ...talk(), ...luna }, { 'x-openai-key': PERSON_KEY });
      expect(errorIn(evs)?.kind).toBe('key_invalid');
      expect(errorIn(evs)?.message).toBe('OpenAI did not accept the key.');
      expect(JSON.stringify(evs)).not.toContain(PERSON_KEY);
      expect(b.logs.join('\n')).not.toContain(PERSON_KEY);
    }
  });

  it('OpenAI busy (429) is model_busy, as for the free models', async () => {
    const b = await boot({}, () => status(429, { 'retry-after': '7' }));
    const evs = await send(b, { ...talk(), ...luna }, { 'x-openai-key': PERSON_KEY });
    expect(errorIn(evs)?.kind).toBe('model_busy');
  });

  it('an id the server does not offer is model_not_allowed; a wrong model field is bad_request', async () => {
    const b = await boot();
    const evs = await send(b, { ...talk(), model: { provider: 'openai', id: 'gpt-6.2-astra' } }, { 'x-openai-key': PERSON_KEY });
    expect(errorIn(evs)?.kind).toBe('model_not_allowed');
    expect(errorIn(evs)?.message).toContain('gpt-6-luna');
    const bad = await send(b, { ...talk(), model: 'gpt-6-luna' }, { 'x-openai-key': PERSON_KEY });
    expect(errorIn(bad)?.kind).toBe('bad_request');
    const other = await send(b, { ...talk(), model: { provider: 'acme', id: 'x' } }, { 'x-openai-key': PERSON_KEY });
    expect(errorIn(other)?.kind).toBe('bad_request');
    expect(b.openai.calls).toHaveLength(0);
  });

  it('a key with spaces or far too long is refused before any call', async () => {
    const b = await boot();
    for (const key of ['sk with spaces in it 0123456789', `sk-${'a'.repeat(600)}`]) {
      const evs = await send(b, { ...talk(), ...luna }, { 'x-openai-key': key });
      expect(errorIn(evs)?.kind).toBe('bad_request');
    }
    expect(b.openai.calls).toHaveLength(0);
  });

  it('without model, the free models answer as before and OpenAI is never called, even with a key header', async () => {
    const b = await boot();
    const evs = await send(b, talk(), { 'x-openai-key': PERSON_KEY });
    expect(errorIn(evs)).toBeUndefined();
    expect(b.free.calls.length).toBeGreaterThan(0);
    expect(b.openai.calls).toHaveLength(0);
    for (const c of b.free.calls) expect(JSON.stringify(c.headers)).not.toContain(PERSON_KEY);
  });

  it('OpenAI calls count against the daily model-call cap', async () => {
    const b = await boot({ DAILY_MODEL_CALLS: '1' });
    await send(b, { ...talk(), ...luna }, { 'x-openai-key': PERSON_KEY });
    const evs = await send(b, { ...talk(), ...luna }, { 'x-openai-key': PERSON_KEY });
    expect(errorIn(evs)?.kind).toBe('daily_budget');
  });
});

describe('health and CORS (R4.4, R4.5)', () => {
  it('health lists the OpenAI models and whether the server has a key, never the key', async () => {
    const b = await boot({ OPENAI_API_KEY: SERVER_KEY });
    const r = await ask(b.port, { path: '/v1/health' });
    expect((r.json as Record<string, unknown>)['openai']).toEqual({ models: [{ id: 'gpt-6-luna', label: 'GPT-6 Luna' }], keySet: true });
    expect(r.text).not.toContain(SERVER_KEY);
  });

  it('a preflight allows the x-openai-key header', async () => {
    const b = await boot();
    const r = await ask(b.port, { method: 'OPTIONS', path: '/v1/board/ask', headers: { origin: 'http://127.0.0.1:5173', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type, x-openai-key' } });
    expect(r.status).toBe(204);
    expect(String(r.headers['access-control-allow-headers'])).toContain('x-openai-key');
  });
});

/** A small valid PNG (signature and header). */
function pngBytes(): Uint8Array {
  const b = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write('IHDR', 12, 'ascii');
  b.writeUInt32BE(8, 16);
  b.writeUInt32BE(8, 20);
  b[24] = 8;
  b[25] = 2;
  return b;
}
