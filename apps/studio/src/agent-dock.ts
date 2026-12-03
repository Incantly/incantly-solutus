/**
 * The agent dock (.kiro/specs/agent-dock): one agent chat beside every app. A sidebar of chats, the messages, a thinking
 * line while the agent works, an approval card that asks "graph or drawn on the board?" before a picture, and the prompt
 * box with the model picker. On the Board it talks to the board's agent; in the other apps it changes the figure.
 * The dock's one state is `DOCK_MACHINE` (docs/state-machines.md, studio).
 */
import { StateMachine } from '@incantly/kernel';
import type { MachineTable } from '@incantly/kernel';
import type { AgentEntry, BoardView } from '@incantly/board';
import type { AiChoice } from './ai-choice';
import { renderMarkdown } from './markdown';
import type { KernelSession } from './session';
import { streamTeach } from './teach-client';
import type { TeachTurn } from './teach-client';

type DockState = 'idle' | 'asking' | 'thinking' | 'drawing';
type DockEvent = 'ask' | 'answer' | 'cancel' | 'send' | 'act' | 'done' | 'stop';

/** `thinking` until the agent changes something, then `drawing`; both are the agent at work. */
export const DOCK_MACHINE: MachineTable<DockState, DockEvent> = {
  idle: { ask: 'asking', send: 'thinking' },
  asking: { answer: 'thinking', cancel: 'idle' },
  thinking: { act: 'drawing', done: 'idle', stop: 'idle' },
  drawing: { act: 'drawing', done: 'idle', stop: 'idle' },
};

/** Words that ask for a picture: the agent asks how to show it first (R3.1). */
export const WANTS_PICTURE = /\b(show|plot|graph|chart|animat\w*|draw|sketch|represent\w*|visuali[sz]\w*|illustrat\w*|diagram)\b/i;

const AS_GRAPH = 'Show it as a live figure, a graph that moves where it can.';
const AS_DRAWING = 'Draw it by hand on the board with shapes, arrows, text and ink. Do not make a figure card.';

type Choice = 'graph' | 'board';

type Message =
  | { readonly who: 'you'; readonly text: string }
  | { readonly who: 'agent'; text: string; note: string }
  | { readonly who: 'notice'; readonly text: string }
  | { readonly who: 'approval'; readonly text: string; answer: string | undefined };

interface Chat {
  readonly id: number;
  title: string;
  readonly messages: Message[];
}

export interface AgentDockOptions {
  readonly ai: AiChoice;
  readonly session: KernelSession;
  /** The app in use. */
  readonly mode: () => string;
  /** The Board's view when the Board is the app in use. */
  readonly board: () => BoardView | undefined;
  /** Switches to the Board and gives its view once it is shown. */
  readonly openBoard: () => BoardView | undefined;
  readonly fetch?: typeof fetch;
}

export interface AgentDock {
  readonly element: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly isOpen: () => boolean;
  open(): void;
  close(): void;
  dispose(): void;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...kids);
  return node;
};

const titleOf = (text: string): string => (text.length > 34 ? `${text.slice(0, 33)}…` : text);

export function mountAgentDock(o: AgentDockOptions): AgentDock {
  const machine = new StateMachine(DOCK_MACHINE, 'idle', () => undefined);
  const chats: Chat[] = [];
  let nextId = 1;
  let chat: Chat = { id: nextId++, title: 'New chat', messages: [] };
  chats.push(chat);
  /** What the running answer is doing, for the thinking line and Stop. */
  const run: { abort: AbortController | undefined; off: (() => void) | undefined } = { abort: undefined, off: undefined };
  const working = (): boolean => machine.state === 'thinking' || machine.state === 'drawing';
  const acted = (): void => {
    if (working()) machine.send('act');
  };
  /** The message waiting on the approval card. */
  const pending: { text: string } = { text: '' };

  // ---- the parts
  const list = h('nav', { class: 'ad-chats', 'aria-label': 'Chats' });
  const newChat = h('button', { type: 'button', class: 'ad-new' }, '＋ New chat');
  const side = h('aside', { class: 'ad-side' }, newChat, h('p', { class: 'ad-side-label' }, 'Recent'), list);
  const sideBtn = h('button', { type: 'button', class: 'ad-icon', title: 'Chats', 'aria-label': 'Show the chats' }, '☰');
  const where = h('span', { class: 'ad-where' });
  const closeBtn = h('button', { type: 'button', class: 'ad-icon', title: 'Close', 'aria-label': 'Close the agent' }, '✕');
  const head = h('header', { class: 'ad-head' }, sideBtn, h('div', { class: 'ad-title' }, h('strong', {}, 'Agent'), where), closeBtn);
  const log = h('div', { class: 'ad-log', role: 'log', 'aria-live': 'polite' });
  const input = h('textarea', { class: 'ad-input', rows: '1', placeholder: 'Ask the agent to draw, graph or explain…', 'aria-label': 'Message the agent' });
  const send = h('button', { type: 'button', class: 'ad-send', 'aria-label': 'Send' }, '↑');
  const stop = h('button', { type: 'button', class: 'ad-stop', 'aria-label': 'Stop' }, '■');
  const model = h('select', { class: 'ad-model', 'aria-label': 'Model' });
  const allow = h('input', { type: 'checkbox', class: 'ad-allow-box' });
  const allowLabel = h('label', { class: 'ad-allow' }, allow, ' Let it change my work');
  const box = h('div', { class: 'ad-box' }, input, h('div', { class: 'ad-tools' }, model, allowLabel, h('span', { class: 'ad-grow' }), stop, send));
  const main = h('section', { class: 'ad-main' }, head, log, box);
  const element = h('div', { class: 'agent-dock', 'aria-label': 'Agent', hidden: '' }, side, main);
  const button = h('button', { type: 'button', class: 'tool-btn agent-btn', title: 'Open the agent' }, '✦ Agent');

  // ---- drawing
  const avatar = (): HTMLElement => h('span', { class: 'ad-avatar', 'aria-hidden': 'true' }, '✦');
  const messageEl = (m: Message, index: number): HTMLElement => {
    if (m.who === 'you') return h('div', { class: 'ad-msg ad-you' }, h('div', { class: 'ad-bubble' }, m.text));
    if (m.who === 'notice') return h('div', { class: 'ad-msg ad-notice' }, h('div', { class: 'ad-notice-box' }, m.text));
    if (m.who === 'agent') {
      const body = h('div', { class: 'ad-md' });
      body.append(renderMarkdown(document, m.text === '' && m.note !== '' ? 'Done.' : m.text));
      return h('div', { class: 'ad-msg ad-agent' }, avatar(), h('div', { class: 'ad-content' }, body, ...(m.note !== '' ? [h('div', { class: 'ad-note' }, m.note)] : [])));
    }
    return approvalEl(m, index);
  };
  const approvalEl = (m: Extract<Message, { who: 'approval' }>, index: number): HTMLElement => {
    const card = h('div', { class: 'ad-card', 'data-index': String(index) });
    card.append(h('div', { class: 'ad-card-head' }, h('span', { class: 'ad-card-dot', 'aria-hidden': 'true' }), 'Needs your answer'), h('p', { class: 'ad-card-q' }, m.text));
    if (m.answer !== undefined) {
      card.classList.add('answered');
      card.append(h('p', { class: 'ad-card-a' }, `✓ ${m.answer}`));
      return h('div', { class: 'ad-msg ad-agent' }, avatar(), h('div', { class: 'ad-content' }, card));
    }
    const opt = (label: string, sub: string, choice: Choice, n: number): HTMLButtonElement => {
      const b = h('button', { type: 'button', class: 'ad-opt', 'data-choice': choice }, h('span', { class: 'ad-opt-n' }, String(n)), h('span', { class: 'ad-opt-text' }, h('strong', {}, label), h('small', {}, sub)));
      b.addEventListener('click', () => answer(m, choice, label));
      return b;
    };
    const other = h('input', { type: 'text', class: 'ad-other', placeholder: 'Or say how you want it…' });
    const go = h('button', { type: 'button', class: 'ad-other-go' }, 'Continue');
    const skip = h('button', { type: 'button', class: 'ad-skip' }, 'Skip');
    go.addEventListener('click', () => {
      const t = other.value.trim();
      if (t !== '') answer(m, t, t);
    });
    other.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') go.click();
    });
    skip.addEventListener('click', () => answer(m, 'skip', 'As you see fit'));
    card.append(
      opt('As a live graph', 'A figure that moves: drag it, slide it, play it', 'graph', 1),
      opt('Drawn on the board', 'By hand, with shapes, arrows and ink', 'board', 2),
      h('div', { class: 'ad-other-row' }, other, go),
      h('div', { class: 'ad-card-foot' }, skip),
    );
    return h('div', { class: 'ad-msg ad-agent' }, avatar(), h('div', { class: 'ad-content' }, card));
  };
  const thinkingEl = (): HTMLElement =>
    h('div', { class: 'ad-msg ad-agent ad-thinking' }, avatar(), h('div', { class: 'ad-content' }, h('span', { class: 'ad-shimmer' }, machine.state === 'drawing' ? 'Drawing…' : 'Thinking…')));
  const emptyEl = (): HTMLElement =>
    h(
      'div',
      { class: 'ad-empty' },
      h('div', { class: 'ad-empty-mark', 'aria-hidden': 'true' }, '✦'),
      h('h3', {}, 'What should we make?'),
      h('p', {}, 'Ask for a graph, an animation, a construction or a drawing. I work on what is open now.'),
      ...['Plot y = sin(x) and its derivative', 'Animate a ball thrown at 45°', 'Draw the water cycle on the board'].map((s) => {
        const b = h('button', { type: 'button', class: 'ad-suggest' }, s);
        b.addEventListener('click', () => {
          input.value = s;
          submit();
        });
        return b;
      }),
    );
  const paintList = (): void => {
    list.replaceChildren(
      ...[...chats].reverse().map((c) => {
        const b = h('button', { type: 'button', class: `ad-chat${c === chat ? ' on' : ''}` }, c.title);
        b.addEventListener('click', () => {
          if (working()) return;
          if (machine.state === 'asking') machine.send('cancel');
          chat = c;
          paint();
        });
        return b;
      }),
    );
  };
  const paint = (): void => {
    where.textContent = o.board() !== undefined ? 'on the Board' : `on the ${o.mode() === 'graphing3d' ? '3D' : o.mode()} figure`;
    log.replaceChildren(...(chat.messages.length === 0 ? [emptyEl()] : chat.messages.map(messageEl)), ...(working() ? [thinkingEl()] : []));
    log.scrollTop = log.scrollHeight;
    send.hidden = working();
    stop.hidden = !working();
    input.disabled = working();
    allowLabel.hidden = o.board() === undefined;
    model.replaceChildren(...o.ai.options().map((x) => h('option', { value: x.value }, x.label)));
    model.value = o.ai.value();
    paintList();
  };
  const fit = (): void => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(160, input.scrollHeight)}px`;
  };

  // ---- the talk
  const add = (m: Message): void => {
    chat.messages.push(m);
    if (chat.title === 'New chat' && m.who === 'you') chat.title = titleOf(m.text);
  };
  const history = (): TeachTurn[] =>
    chat.messages.flatMap((m): TeachTurn[] => (m.who === 'you' ? [{ role: 'user', text: m.text }] : m.who === 'agent' && m.text !== '' ? [{ role: 'assistant', text: m.text }] : [])).slice(-10);

  const submit = (): void => {
    const text = input.value.trim();
    if (text === '' || working()) return;
    if (machine.state === 'asking') machine.send('cancel');
    input.value = '';
    fit();
    add({ who: 'you', text });
    if (WANTS_PICTURE.test(text)) {
      pending.text = text;
      add({ who: 'approval', text: 'How should I show this?', answer: undefined });
      machine.send('ask');
      paint();
      return;
    }
    machine.send('send');
    void work(text, o.board());
  };
  const answer = (m: Extract<Message, { who: 'approval' }>, choice: Choice | string, label: string): void => {
    if (machine.state !== 'asking' || m.answer !== undefined) return;
    m.answer = label;
    machine.send('answer');
    if (choice === 'graph') void work(`${pending.text}\n\n${AS_GRAPH}`, o.board());
    else if (choice === 'board') {
      // drawn by hand happens on the Board: switch to it in any app
      const view = o.board() ?? o.openBoard();
      if (view === undefined) {
        finish({ who: 'notice', text: 'The Board could not be opened.' });
        return;
      }
      void work(`${pending.text}\n\n${AS_DRAWING}`, view);
    } else if (choice === 'skip') void work(pending.text, o.board());
    else void work(`${pending.text}\n\n${choice}`, o.board());
  };
  const finish = (last?: Message): void => {
    run.off?.();
    run.off = undefined;
    run.abort = undefined;
    if (last !== undefined) add(last);
    if (working()) machine.send('done');
    paint();
  };

  const work = async (text: string, view: BoardView | undefined): Promise<void> => {
    paint();
    if (view !== undefined) await onBoard(text, view);
    else await onFigure(text);
  };

  const onBoard = async (text: string, view: BoardView): Promise<void> => {
    const service = view.agent.service;
    const seen = service.entries.length === 0 ? 0 : (service.entries[service.entries.length - 1] as AgentEntry).id;
    const reply: Message = { who: 'agent', text: '', note: '' };
    add(reply);
    run.off = service.on(() => {
      const fresh = service.entries.filter((e) => e.id > seen && e.who !== 'you');
      const said = fresh.filter((e) => e.who === 'agent').map((e) => e.text);
      reply.text = said.join('\n\n');
      if (said.length > 0) acted();
      const problems = fresh.filter((e) => e.who === 'notice').map((e) => e.text);
      reply.note = problems.join(' ');
      paint();
    });
    await service.talk(text, allow.checked);
    if (reply.text === '' && reply.note === '') reply.text = 'Done.';
    finish();
  };

  const onFigure = async (text: string): Promise<void> => {
    const abort = new AbortController();
    run.abort = abort;
    const reply: Message = { who: 'agent', text: '', note: '' };
    const turns = history().slice(0, -1);
    add(reply);
    let lines = 0;
    let problem = '';
    try {
      for await (const ev of streamTeach({ mode: o.mode(), script: o.session.save(), t: o.session.time(), text, history: turns }, abort.signal, o.fetch)) {
        if ('say' in ev) reply.text += ev.say;
        else if ('lines' in ev) {
          const r = o.session.applyLines(ev.lines, 'The agent', 'independent', 'model');
          if (r.ok) lines += ev.lines.length;
          else problem = r.error.message;
          acted();
        } else if ('control' in ev) {
          if (ev.control.op === 'pause') o.session.pause();
          else if (ev.control.op === 'resume') o.session.play();
          else if (ev.control.t !== undefined) void o.session.setTime(ev.control.t);
        } else if ('error' in ev) {
          problem = ev.error.message;
        }
        const added = lines > 0 ? `Added ${lines} line${lines === 1 ? '' : 's'} to the figure` : '';
        reply.note = [added, problem].filter((x) => x !== '').join(' · ');
        paint();
      }
    } catch {
      if (!abort.signal.aborted) reply.note = 'The agent could not answer.';
    }
    if (reply.text === '' && reply.note === '') reply.text = 'Done.';
    finish();
  };

  // ---- events
  send.addEventListener('click', submit);
  stop.addEventListener('click', () => {
    if (!working()) return;
    run.abort?.abort();
    o.board()?.agent.service.stop();
    run.off?.();
    run.off = undefined;
    add({ who: 'notice', text: 'Stopped. What it made stays.' });
    machine.send('stop');
    paint();
  });
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  });
  // the dock's keys and pastes are the dock's: the board and the graph never see them
  for (const kind of ['keydown', 'keyup', 'paste', 'copy', 'cut'] as const) element.addEventListener(kind, (e) => e.stopPropagation());
  model.addEventListener('change', () => o.ai.set(model.value));
  newChat.addEventListener('click', () => {
    if (working()) return;
    if (machine.state === 'asking') machine.send('cancel');
    chat = { id: nextId++, title: 'New chat', messages: [] };
    chats.push(chat);
    paint();
    input.focus();
  });
  sideBtn.addEventListener('click', () => element.classList.toggle('no-side'));
  const offAi = o.ai.subscribe(paint);

  const api: AgentDock = {
    element,
    button,
    isOpen: () => !element.hidden,
    open() {
      element.hidden = false;
      button.classList.add('on');
      paint();
      input.focus();
      // the graph and the board fit the room left
      window.dispatchEvent(new Event('resize'));
    },
    close() {
      element.hidden = true;
      button.classList.remove('on');
      window.dispatchEvent(new Event('resize'));
    },
    dispose() {
      offAi();
      run.abort?.abort();
      run.off?.();
      element.remove();
    },
  };
  closeBtn.addEventListener('click', () => api.close());
  button.addEventListener('click', () => (api.isOpen() ? api.close() : api.open()));
  paint();
  return api;
}
