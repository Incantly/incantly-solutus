/**
 * Which model the board's agent uses, and the person's OpenAI key (.kiro/specs/board-openai R2, R3). Both are kept on
 * this device, each in its own storage entry apart from the settings registry, so no settings snapshot, file line, figure
 * or board save can hold them. This file is the only one that reads or writes them. Without storage (a private window,
 * a test) both live in memory for the page.
 */
import type { RequestExtras } from '@incantly/board';
import type { StorageLike } from '@incantly/modes';

export const MODEL_KEY = 'incantly.ai-model';
export const OPENAI_KEY = 'incantly.openai-key';
export const EFFORT_KEY = 'incantly.ai-reasoning';

/** The free OpenRouter models, as the server tries them. */
export const FREE = 'free';

/** An OpenAI model the server offers (from `GET /v1/health`). */
export interface AiModel {
  readonly id: string;
  readonly label: string;
}

/** GPT-6 Luna, offered before the server has said its list (board-openai R1.2). */
export const DEFAULT_OPENAI: readonly AiModel[] = [{ id: 'gpt-6-luna', label: 'GPT-6 Luna' }];

/** How much GPT-6 Luna thinks before it answers. `none` is the only level that draws through Chat Completions. */
export const EFFORTS = [
  { id: 'none', label: 'None' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'xhigh', label: 'Extra high' },
  { id: 'max', label: 'Max' },
] as const;

export type Effort = (typeof EFFORTS)[number]['id'];

const effortOf = (raw: string | null): Effort => (EFFORTS.some((e) => e.id === raw) ? (raw as Effort) : 'none');

/** What the agent runs on: `free`, or `openai:<id>`. */
export type ModelChoice = typeof FREE | `openai:${string}`;

/** Where the agent cannot run now, in words for the panel and the AI tab; undefined when it can. */
export type Blocked = string | undefined;

export interface AiChoice {
  /** `free` or `openai:<id>`. */
  value(): ModelChoice;
  /** The OpenAI model picked, or undefined for the free models. */
  openaiModel(): AiModel | undefined;
  /** How much an OpenAI model thinks. Free models ignore it. */
  effort(): Effort;
  /** The thinking levels, in order. */
  efforts(): readonly { readonly id: Effort; readonly label: string }[];
  /** Picks a thinking level; one that is not a level is ignored. */
  setEffort(value: string): void;
  /** Picks a choice; one not offered is ignored. */
  set(value: string): void;
  /** The choices offered, in order: the free models, then each OpenAI model. */
  options(): readonly { readonly value: ModelChoice; readonly label: string }[];
  /** The server's OpenAI models and whether it has its own key. */
  setServer(models: readonly AiModel[], serverKey: boolean): void;
  /** True when a key of the person's is saved. */
  hasKey(): boolean;
  /** The saved key's last four characters as `sk-…abcd`, never more; undefined with none. */
  keyHint(): string | undefined;
  /** Saves the person's key; a blank or a wrong-looking one gives the reason. */
  saveKey(key: string): { readonly ok: true } | { readonly ok: false; readonly message: string };
  removeKey(): void;
  /** Why the choice cannot run now (OpenAI with no key here or on the server). */
  blocked(): Blocked;
  /** The label under the agent panel's title for the choice. */
  label(): string;
  /** The model field and the key header for one board request (only the key header holds the key). */
  extras(): RequestExtras;
  /** Calls `fn` on every change; gives the unsubscribe. */
  subscribe(fn: () => void): () => void;
}

/** Characters a key may have: printable, no spaces. OpenAI's keys start `sk-`. */
const KEY_SHAPE = /^[\x21-\x7e]{20,512}$/;

const read = (s: StorageLike | null, k: string): string | null => {
  try {
    return s?.getItem(k) ?? null;
  } catch {
    return null;
  }
};

export function createAiChoice(storage: StorageLike | null): AiChoice {
  // the page's copy: storage may refuse a write (full, private), and then this copy holds for the page
  const data: { choice: string; key: string | null; models: readonly AiModel[]; serverKey: boolean; effort: Effort } = {
    choice: read(storage, MODEL_KEY) ?? FREE,
    key: read(storage, OPENAI_KEY),
    models: DEFAULT_OPENAI,
    serverKey: false,
    effort: effortOf(read(storage, EFFORT_KEY)),
  };
  const listeners = new Set<() => void>();
  const changed = (): void => {
    for (const fn of [...listeners]) fn();
  };
  const write = (k: string, v: string | null): void => {
    try {
      if (v === null) storage?.removeItem(k);
      else storage?.setItem(k, v);
    } catch {
      // storage refused: the page's copy still holds it until the page closes
    }
  };
  const modelOf = (choice: string): AiModel | undefined => (choice.startsWith('openai:') ? data.models.find((m) => `openai:${m.id}` === choice) : undefined);
  const value = (): ModelChoice => (modelOf(data.choice) !== undefined ? (data.choice as ModelChoice) : FREE);

  const api: AiChoice = {
    value,
    openaiModel: () => modelOf(value()),
    effort: () => data.effort,
    efforts: () => EFFORTS,
    setEffort(v) {
      const next = effortOf(v);
      if (next === data.effort && v === next) return;
      if (!EFFORTS.some((e) => e.id === v)) return;
      data.effort = next;
      write(EFFORT_KEY, next);
      changed();
    },
    set(v) {
      if (v !== FREE && modelOf(v) === undefined) return;
      if (v === data.choice) return;
      data.choice = v;
      write(MODEL_KEY, v);
      changed();
    },
    options: () => [{ value: FREE, label: 'Free models' }, ...data.models.map((m) => ({ value: `openai:${m.id}` as ModelChoice, label: `${m.label} (OpenAI)` }))],
    setServer(models, serverKey) {
      data.models = models.length > 0 ? models : DEFAULT_OPENAI;
      data.serverKey = serverKey;
      changed();
    },
    hasKey: () => data.key !== null,
    keyHint: () => (data.key === null ? undefined : `${data.key.startsWith('sk-') ? 'sk-' : ''}…${data.key.slice(-4)}`),
    saveKey(raw) {
      const key = raw.trim();
      if (key === '') return { ok: false, message: 'Paste your OpenAI key first.' };
      if (!KEY_SHAPE.test(key)) return { ok: false, message: 'That does not look like an OpenAI key (it starts with sk- and has no spaces).' };
      data.key = key;
      write(OPENAI_KEY, key);
      changed();
      return { ok: true };
    },
    removeKey() {
      if (data.key === null) return;
      data.key = null;
      write(OPENAI_KEY, null);
      changed();
    },
    blocked() {
      if (modelOf(value()) === undefined) return undefined;
      return data.key !== null || data.serverKey ? undefined : 'Add your OpenAI key in Settings → AI.';
    },
    label() {
      const m = modelOf(value());
      if (m === undefined) return 'Free AI models; check what it draws';
      return `${m.label} on ${data.key !== null ? 'your' : "the server's"} OpenAI key; check what it draws`;
    },
    extras() {
      const m = modelOf(value());
      if (m === undefined) return {};
      return {
        fields: { model: { provider: 'openai', id: m.id }, ...(data.effort === 'none' ? {} : { reasoning: data.effort }) },
        ...(data.key !== null ? { headers: { 'x-openai-key': data.key } } : {}),
      };
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return api;
}
