/**
 * The board agent's model picker and the OpenAI key in the studio (.kiro/specs/board-openai R2, R3, R5.2). `fetch` is
 * replaced, so nothing reaches a network.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardAgentRequest, BoardView } from '@incantly/board';
import { FREE, MODEL_KEY, OPENAI_KEY, createAiChoice } from '../src/ai-choice';
import { DEMO_LABEL } from '../src/board-demo-agent';
import { mountStudio } from '../src/studio-page';
import type { Mounted } from '../src/studio-page';

const KEY = 'sk-proj-TESTONLY0123456789abcdefWXYZ';

class MemoryStorage {
  readonly map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ndjson = (...events: unknown[]): Response => new Response(`${events.map((e) => JSON.stringify(e)).join('\n')}\n`, { status: 200 });
const HEALTH = { ok: true, provider: 'openrouter', keySet: true, ready: true, openai: { models: [{ id: 'gpt-6-luna', label: 'GPT-6 Luna' }], keySet: false } };

async function waitFor(check: () => boolean, ms = 3000): Promise<boolean> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) return false;
    await new Promise((r) => setTimeout(r, 10));
  }
  return true;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the AI choice on this device (R2.3, R3.1, R3.2)', () => {
  it('starts on the free models; GPT-6 Luna is offered; a choice is kept across a reload', () => {
    const storage = new MemoryStorage();
    const ai = createAiChoice(storage);
    expect(ai.value()).toBe(FREE);
    expect(ai.options().map((o) => o.label)).toEqual(['Free models', 'GPT-6 Luna (OpenAI)']);
    ai.set('openai:gpt-6-luna');
    expect(storage.getItem(MODEL_KEY)).toBe('openai:gpt-6-luna');
    expect(createAiChoice(storage).openaiModel()?.id).toBe('gpt-6-luna');
  });

  it('a choice not offered is ignored', () => {
    const ai = createAiChoice(null);
    ai.set('openai:gpt-6.2-astra');
    expect(ai.value()).toBe(FREE);
  });

  it('the key is kept in its own entry, shown only as its last four characters, and removed', () => {
    const storage = new MemoryStorage();
    const ai = createAiChoice(storage);
    expect(ai.saveKey(`  ${KEY}  `)).toEqual({ ok: true });
    expect(storage.getItem(OPENAI_KEY)).toBe(KEY);
    expect(ai.keyHint()).toBe('sk-…WXYZ');
    expect(storage.getItem('incantly.settings.v1') ?? '').not.toContain(KEY);
    ai.removeKey();
    expect(storage.getItem(OPENAI_KEY)).toBeNull();
    expect(ai.hasKey()).toBe(false);
  });

  it('a blank or wrong-looking key is refused with the reason', () => {
    const ai = createAiChoice(null);
    expect(ai.saveKey('   ').ok).toBe(false);
    expect(ai.saveKey('sk short').ok).toBe(false);
    expect(ai.hasKey()).toBe(false);
  });

  it('OpenAI with no key here and none on the server is blocked; a key, or the server\'s, unblocks it', () => {
    const ai = createAiChoice(null);
    ai.set('openai:gpt-6-luna');
    expect(ai.blocked()).toBe('Add your OpenAI key in Settings → AI.');
    ai.setServer([{ id: 'gpt-6-luna', label: 'GPT-6 Luna' }], true);
    expect(ai.blocked()).toBeUndefined();
    ai.setServer([{ id: 'gpt-6-luna', label: 'GPT-6 Luna' }], false);
    ai.saveKey(KEY);
    expect(ai.blocked()).toBeUndefined();
  });

  it('the extras hold the model field and the key only in the header', () => {
    const ai = createAiChoice(null);
    expect(ai.extras()).toEqual({});
    ai.set('openai:gpt-6-luna');
    ai.saveKey(KEY);
    const x = ai.extras();
    expect(x.fields).toEqual({ model: { provider: 'openai', id: 'gpt-6-luna' } });
    expect(x.headers).toEqual({ 'x-openai-key': KEY });
    expect(JSON.stringify(x.fields)).not.toContain(KEY);
  });
});

describe('the studio: Settings → AI and the agent panel (R2.1, R2.2, R3.3)', () => {
  let root: HTMLElement;
  let m: Mounted;
  const mount = (storage: MemoryStorage | null = new MemoryStorage()): void => {
    root = document.createElement('div');
    document.body.append(root);
    m = mountStudio(root, { raf: () => 1, caf: () => undefined, storage, mode: 'notes' });
  };
  afterEach(() => {
    m.dispose();
    root.remove();
  });
  const view = (): BoardView => m.board.view() as BoardView;
  const openAiTab = (): HTMLElement => {
    m.modes.openSettings();
    (root.querySelector('.settings-tabs [data-tab="ai"]') as HTMLButtonElement).click();
    return root.querySelector('.ai-tab') as HTMLElement;
  };
  const circle = (): BoardAgentRequest => ({ kind: 'circle', choice: 'formula', items: [{ id: 'shape:a1', kind: 'text', box: [0, 0, 100, 40], text: 'y = x^2' }], more: 0, circle: [0, 0, 100, 40], page: view().core.pages.current as string });

  it('the AI tab and the panel picker show the same choice, and changing either changes both', async () => {
    vi.stubGlobal('fetch', async () => json(HEALTH));
    mount();
    const tab = openAiTab();
    const settingsPick = tab.querySelector('#set-ai-model') as HTMLSelectElement;
    const panelPick = root.querySelector('.ib-agent-model') as HTMLSelectElement;
    expect(panelPick).not.toBeNull();
    expect([...settingsPick.options].map((o) => o.textContent)).toEqual(['Free models', 'GPT-6 Luna (OpenAI)']);
    expect(panelPick.value).toBe(FREE);
    settingsPick.value = 'openai:gpt-6-luna';
    settingsPick.dispatchEvent(new Event('change'));
    expect(panelPick.value).toBe('openai:gpt-6-luna');
    panelPick.value = FREE;
    panelPick.dispatchEvent(new Event('change'));
    expect((root.querySelector('#set-ai-model') as HTMLSelectElement).value).toBe(FREE);
  });

  it('with OpenAI picked and a key saved, the board request carries the model and the key header to /v1/board/ask', async () => {
    const sent: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (String(url) === '/v1/health') return json(HEALTH);
      sent.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string>, body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return ndjson({ actions: [{ op: 'write', text: 'luna says hi', at: 'free' }] }, { done: true });
    });
    const storage = new MemoryStorage();
    mount(storage);
    const tab = openAiTab();
    (tab.querySelector('#set-ai-key') as HTMLInputElement).value = KEY;
    (tab.querySelector('.ai-key-save') as HTMLButtonElement).click();
    expect((tab.querySelector('#set-ai-key') as HTMLInputElement).value).toBe('');
    expect(tab.querySelector('.ai-key-saved')?.textContent).toBe('Saved key: sk-…WXYZ');
    const pick = tab.querySelector('#set-ai-model') as HTMLSelectElement;
    pick.value = 'openai:gpt-6-luna';
    pick.dispatchEvent(new Event('change'));
    expect(await waitFor(() => (view().element.querySelector('.ib-agent-demo')?.textContent ?? '').includes('GPT-6 Luna'))).toBe(true);
    const outcome = await view().agent.service.ask(circle(), 'Formula');
    expect(outcome.ok).toBe(true);
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe('/v1/board/ask');
    expect(sent[0]?.headers['x-openai-key']).toBe(KEY);
    expect(sent[0]?.body['model']).toEqual({ provider: 'openai', id: 'gpt-6-luna' });
    expect(JSON.stringify(sent[0]?.body)).not.toContain(KEY);
    // the key is in no save of the figure or the board, and not in the settings entry
    expect(m.session.save()).not.toContain(KEY);
    expect(JSON.stringify(view().core.store.all('shape'))).not.toContain(KEY);
    expect([...storage.map.entries()].filter(([k]) => k !== OPENAI_KEY).map(([, v]) => v).join('')).not.toContain(KEY);
  });

  it('OpenAI picked with no key: the panel says to add one, and no request leaves', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url));
      return json(HEALTH);
    });
    mount();
    await waitFor(() => calls.includes('/v1/health'));
    const panelPick = root.querySelector('.ib-agent-model') as HTMLSelectElement;
    panelPick.value = 'openai:gpt-6-luna';
    panelPick.dispatchEvent(new Event('change'));
    expect(view().element.querySelector('.ib-agent-demo')?.textContent).toBe('Add your OpenAI key in Settings → AI.');
    const outcome = await view().agent.service.ask(circle(), 'Formula');
    expect(outcome.ok).toBe(false);
    expect(JSON.stringify(outcome)).toContain('Add your OpenAI key');
    expect(calls).not.toContain('/v1/board/ask');
  });

  it('free models with no server key keep the demo agent and its label (as before)', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url));
      return json({ ...HEALTH, ready: false, keySet: false });
    });
    mount();
    await waitFor(() => calls.includes('/v1/health'));
    await new Promise((r) => setTimeout(r, 30));
    expect(view().element.querySelector('.ib-agent-demo')?.textContent).toBe(DEMO_LABEL);
  });
});
