/**
 * The AI tab of the settings sheet (.kiro/specs/board-openai R2.1, R3.1): the model the board's agent uses, and the
 * person's OpenAI key. The key field is a password field; after Save it is emptied and only `sk-…abcd` shows.
 */
import type { AiChoice } from './ai-choice';
import type { SettingsTab } from './modes/app';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...kids);
  return node;
};

export interface AiTab extends SettingsTab {
  dispose(): void;
}

export function aiSettingsTab(ai: AiChoice): AiTab {
  const model = h('select', { id: 'set-ai-model', class: 'ai-model' });
  model.addEventListener('change', () => ai.set(model.value));
  const effort = h('select', { id: 'set-ai-effort', class: 'ai-effort' });
  effort.addEventListener('change', () => ai.setEffort(effort.value));
  const effortRow = h('div', { class: 'setting-row', 'data-setting': 'ai-effort' }, h('label', { for: 'set-ai-effort', class: 'setting-label' }, 'Thinking'), effort);
  const key = h('input', { type: 'password', id: 'set-ai-key', class: 'ai-key', autocomplete: 'off', spellcheck: 'false', placeholder: 'sk-…' });
  const save = h('button', { type: 'button', class: 'tool-btn ai-key-save' }, 'Save');
  const remove = h('button', { type: 'button', class: 'tool-btn ai-key-remove' }, 'Remove');
  const saved = h('p', { class: 'ai-key-saved', 'aria-live': 'polite' });
  const note = h('p', { class: 'ai-note', role: 'status' });
  save.addEventListener('click', () => {
    const r = ai.saveKey(key.value);
    key.value = '';
    note.textContent = r.ok ? 'Key saved on this device.' : r.message;
  });
  remove.addEventListener('click', () => {
    ai.removeKey();
    note.textContent = 'Key removed from this device.';
  });
  key.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') save.click();
  });
  const body = h(
    'div',
    { class: 'ai-tab' },
    h('div', { class: 'setting-row', 'data-setting': 'ai-model' }, h('label', { for: 'set-ai-model', class: 'setting-label' }, 'Board agent model'), model),
    effortRow,
    h('p', { class: 'ai-help' }, 'Free models run on our server at no cost. An OpenAI model needs an OpenAI key, and each answer costs you a little (GPT-6 Luna: $0.10 in, $0.50 out per million tokens). None is the fastest. Low and above let GPT-6 Luna think before it draws.'),
    h('div', { class: 'setting-row', 'data-setting': 'ai-key' }, h('label', { for: 'set-ai-key', class: 'setting-label' }, 'OpenAI key'), key),
    h('div', { class: 'ai-key-actions' }, save, remove),
    saved,
    h('p', { class: 'ai-help' }, 'The key stays in this browser and goes only to our server with each board request. Anyone who can use this browser can use it. Remove it on a shared computer.'),
    note,
  );
  const sync = (): void => {
    model.replaceChildren(...ai.options().map((o) => h('option', { value: o.value }, o.label)));
    model.value = ai.value();
    effort.replaceChildren(...ai.efforts().map((o) => h('option', { value: o.id }, o.label)));
    effort.value = ai.effort();
    effortRow.hidden = ai.openaiModel() === undefined;
    const hint = ai.keyHint();
    saved.textContent = hint === undefined ? 'No key saved.' : `Saved key: ${hint}`;
    remove.disabled = hint === undefined;
    const blocked = ai.blocked();
    if (blocked !== undefined) note.textContent = blocked;
  };
  sync();
  const off = ai.subscribe(sync);
  return { id: 'ai', title: 'AI', render: () => body, dispose: off };
}
