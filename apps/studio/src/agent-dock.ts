/**
 * The agent dock (.kiro/specs/agent-dock): one agent chat beside every app. A sidebar of chats, the messages, a thinking
 * line while the agent works, an approval card before a picture (the question fits the app), and the prompt box with
 * the model picker. A reply that arrives in pieces is shown as it arrives; a reply that arrives whole is typed out.
 * What the agent did is one closed row. On the Board it talks to the board's agent; in the other apps it changes the figure.
 * The dock's one state is `DOCK_MACHINE` (docs/state-machines.md, studio).
 */
import { StateMachine } from '@incantly/kernel';
import type { MachineTable } from '@incantly/kernel';
import type { AgentEntry, BoardView } from '@incantly/board';
import { briefOf, answersOf, askInstruction, boardNeedsGraphChoice, editInstruction, foldSteps, formulaApp, graphChoiceInstruction, isStepLine, questionsReady, readAsk, stepsLabel } from './agent-ask';
import type { AgentQuestion } from './agent-ask';
import type { AiChoice } from './ai-choice';
import { renderMarkdown } from './markdown';
import type { KernelSession } from './session';
import { streamTeach } from './teach-client';
import type { TeachTurn } from './teach-client';
import { browserRecogniser, canListen } from './voice-audio';
import type { Recogniser } from './voice';

type DockState = 'idle' | 'asking' | 'thinking' | 'drawing';
type DockEvent = 'ask' | 'answer' | 'cancel' | 'send' | 'act' | 'done' | 'stop';

/** `thinking` until the agent changes something, then `drawing`; both are the agent at work. */
export const DOCK_MACHINE: MachineTable<DockState, DockEvent> = {
  idle: { ask: 'asking', send: 'thinking' },
  asking: { answer: 'thinking', cancel: 'idle' },
  thinking: { act: 'drawing', done: 'idle', stop: 'idle', ask: 'asking' },
  drawing: { act: 'drawing', done: 'idle', stop: 'idle' },
};

/** The microphone: idle, or hearing until the person switches it off. */
type HearState = 'idle' | 'hearing';
type HearEvent = 'start' | 'stop';
const HEAR_MACHINE: MachineTable<HearState, HearEvent> = {
  idle: { start: 'hearing' },
  hearing: { stop: 'idle' },
};

/** A piece this short, or a later piece of a stream, is shown as it arrives. A longer first piece is typed out. */
const PIECE = 160;
/** Letters a second when a reply arrives whole. */
const LETTERS_A_SECOND = 110;

type AgentMessage = { readonly who: 'agent'; text: string; shown: number; note: string; steps: string[]; stepsOpen: boolean; readonly ask: string; parts: number };
type ApprovalMessage = { readonly who: 'approval'; readonly questions: readonly AgentQuestion[]; picks: Record<string, string[]>; blanks: Record<string, string>; answer: string | undefined };

type Message = { readonly who: 'you'; readonly text: string } | AgentMessage | { readonly who: 'notice'; readonly text: string } | ApprovalMessage;

const reducedMotion = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  /** Shows the chats of the app that is open now. */
  followScene(): void;
  dispose(): void;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...kids);
  return node;
};

const titleOf = (text: string): string => (text.length > 34 ? `${text.slice(0, 33)}…` : text);

/** Sliders: the Board's thinking level and the edit checkbox live behind this, not in the prompt row. */
const optionsIcon = (): SVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.8');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('d', 'M4 7h8M16 7h4M4 17h4M12 17h8');
  const a = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  a.setAttribute('cx', '14');
  a.setAttribute('cy', '7');
  a.setAttribute('r', '2');
  a.setAttribute('fill', 'none');
  a.setAttribute('stroke', 'currentColor');
  a.setAttribute('stroke-width', '1.8');
  const b = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  b.setAttribute('cx', '10');
  b.setAttribute('cy', '17');
  b.setAttribute('r', '2');
  b.setAttribute('fill', 'none');
  b.setAttribute('stroke', 'currentColor');
  b.setAttribute('stroke-width', '1.8');
  svg.append(path, a, b);
  return svg;
};

/** The microphone icon. Speaking is the pressed state of the button, not a second picture. */
const micIcon = (): SVGElement => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', 'M12 14a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v5a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z');
  svg.append(path);
  return svg;
};

export function mountAgentDock(o: AgentDockOptions): AgentDock {
  const machine = new StateMachine(DOCK_MACHINE, 'idle', () => undefined);
  /** Each app keeps its own chats. The key is the mode id, and `current` is the chat on screen for that app. */
  interface Bucket {
    readonly chats: Chat[];
    current: number;
  }
  const buckets = new Map<string, Bucket>();
  let nextId = 1;
  const sceneKey = (): string => o.mode();
  const bucketOf = (key: string): Bucket => {
    const found = buckets.get(key);
    if (found !== undefined) return found;
    const made: Chat = { id: nextId++, title: 'New chat', messages: [] };
    const bucket: Bucket = { chats: [made], current: made.id };
    buckets.set(key, bucket);
    return bucket;
  };
  let scene = sceneKey();
  let chat = bucketOf(scene).chats[0] as Chat;
  /** The chat a running turn writes to. Switching app shows another chat and leaves this one in place. */
  let live = chat;
  const everyChat = (): readonly Chat[] => [...buckets.values()].flatMap((bucket) => bucket.chats);
  /** What the running answer is doing, for the thinking line and Stop. */
  const run: { abort: AbortController | undefined; off: (() => void) | undefined } = { abort: undefined, off: undefined };
  const working = (): boolean => machine.state === 'thinking' || machine.state === 'drawing';
  const acted = (): void => {
    if (working()) machine.send('act');
  };
  /** The message waiting on the approval card. */
  const pending: { text: string } = { text: '' };
  /** The typing of a reply that arrived whole. 0 when nothing is typing. */
  let frame = 0;
  const hear = new StateMachine(HEAR_MACHINE, 'idle', () => undefined);
  let ear: Recogniser | undefined;
  /** Words already in the box when the microphone was switched on. The recogniser's text is added after them. */
  const speech = { prefix: '' };
  const showMic = (on: boolean): void => {
    mic.setAttribute('aria-pressed', on ? 'true' : 'false');
    mic.setAttribute('aria-label', on ? 'Stop the microphone' : 'Speak');
    mic.title = on ? 'Stop the microphone' : 'Speak';
  };
  const stopHearing = (): void => {
    ear?.stop();
    ear = undefined;
    if (hear.state === 'hearing') hear.send('stop');
    showMic(false);
  };
  /** Opens the microphone and leaves it open. A failure is the only thing that switches it off. */
  const openEar = (): void => {
    const rec = browserRecogniser(true);
    if (rec === undefined) {
      stopHearing();
      return;
    }
    ear = rec;
    rec.start({
      onText(text) {
        if (speech.prefix === '') input.value = text;
        else if (text === '') input.value = speech.prefix;
        else input.value = `${speech.prefix} ${text}`;
        fit();
      },
      onEnd() {
        stopHearing();
      },
    });
  };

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
  const mic = h('button', { type: 'button', class: 'ad-mic', 'aria-label': 'Speak', 'aria-pressed': 'false', title: 'Speak' }, micIcon());
  if (!canListen()) mic.hidden = true;
  const model = h('select', { class: 'ad-model', 'aria-label': 'Model' });
  const think = h('select', { class: 'ad-think', 'aria-label': 'Thinking' });
  const allow = h('input', { type: 'checkbox', class: 'ad-allow-box' });
  const allowLabel = h('label', { class: 'ad-allow' }, allow, 'Let it change my work');
  const thinkRow = h('label', { class: 'ad-options-row' }, 'Thinking', think);
  const panel = h('div', { class: 'ad-options-panel', role: 'group', 'aria-label': 'Board options', hidden: '' }, thinkRow, allowLabel);
  const optionsBtn = h('button', { type: 'button', class: 'ad-options-btn', title: 'Board options', 'aria-label': 'Board options', 'aria-expanded': 'false' }, optionsIcon());
  const options = h('div', { class: 'ad-options', hidden: '' }, optionsBtn, panel);
  const tools = h('div', { class: 'ad-tools' }, model, think, options, h('span', { class: 'ad-grow' }), mic, stop, send);
  const box = h('div', { class: 'ad-box' }, input, tools);
  const closeOptions = (): void => {
    panel.hidden = true;
    optionsBtn.setAttribute('aria-expanded', 'false');
  };
  const main = h('section', { class: 'ad-main' }, head, log, box);
  const element = h('div', { class: 'agent-dock', 'aria-label': 'Agent', hidden: '' }, side, main);
  const button = h('button', { type: 'button', class: 'tool-btn agent-btn', title: 'Open the agent' }, '✦ Agent');

  // ---- drawing
  const avatar = (): HTMLElement => h('span', { class: 'ad-avatar', 'aria-hidden': 'true' }, '✦');
  /** Copy and Retry wait until the reply is on screen and the agent has stopped. */
  const settled = (m: AgentMessage): boolean => !working() && m.text !== '' && m.shown >= m.text.length;
  const emptyReply = (ask: string): AgentMessage => ({ who: 'agent', text: '', shown: 0, note: '', steps: [], stepsOpen: false, ask, parts: 0 });
  const fillAgent = (msgEl: HTMLElement, m: AgentMessage): void => {
    const content = msgEl.querySelector('.ad-content');
    if (!(content instanceof HTMLElement)) return;
    const foundMd = content.querySelector('.ad-md');
    const md = foundMd instanceof HTMLElement ? foundMd : h('div', { class: 'ad-md' });
    if (md.parentNode === null) content.prepend(md);
    const slice = m.text.slice(0, Math.max(0, Math.min(m.shown, m.text.length)));
    const live = m.text !== '' && !settled(m);
    const key = `${m.shown}/${m.text.length}/${live ? '1' : '0'}`;
    if (md.dataset['key'] !== key) {
      md.dataset['key'] = key;
      md.classList.toggle('live', live);
      md.hidden = slice === '';
      md.replaceChildren(renderMarkdown(document, slice));
    }
    const foundBtn = content.querySelector('.ad-steps');
    if (m.steps.length === 0) {
      foundBtn?.remove();
      content.querySelector('.ad-step-list')?.remove();
    } else {
      const stepsBtn = foundBtn instanceof HTMLButtonElement ? foundBtn : h('button', { type: 'button', class: 'ad-steps' });
      if (stepsBtn.parentNode === null) {
        stepsBtn.addEventListener('click', () => {
          m.stepsOpen = !m.stepsOpen;
          paint(true);
        });
        md.after(stepsBtn);
      }
      const label = `${m.stepsOpen ? '▾' : '▸'} ${stepsLabel(m.steps.length, m.steps)}`;
      if (stepsBtn.textContent !== label) stepsBtn.textContent = label;
      stepsBtn.setAttribute('aria-expanded', m.stepsOpen ? 'true' : 'false');
      const foundList = content.querySelector('.ad-step-list');
      const list = foundList instanceof HTMLOListElement ? foundList : h('ol', { class: 'ad-step-list' });
      if (list.parentNode === null) stepsBtn.after(list);
      list.hidden = !m.stepsOpen;
      if (m.stepsOpen) {
        const folded = foldSteps(m.steps);
        if ([...list.children].map((node) => node.textContent).join('\n') !== folded.join('\n')) list.replaceChildren(...folded.map((line) => h('li', {}, line)));
      }
    }
    let note = content.querySelector('.ad-note');
    if (m.note === '') note?.remove();
    else {
      if (!(note instanceof HTMLElement)) {
        note = h('div', { class: 'ad-note' });
        content.append(note);
      }
      if (note.textContent !== m.note) note.textContent = m.note;
    }
    const actions = content.querySelector('.ad-actions');
    if (!settled(m)) actions?.remove();
    else if (actions === null) {
      const copy = h('button', { type: 'button', class: 'ad-quiet' }, 'Copy');
      const retry = h('button', { type: 'button', class: 'ad-quiet' }, 'Retry');
      copy.addEventListener('click', () => {
        const writing = navigator.clipboard?.writeText(m.text);
        if (writing === undefined) return;
        void writing.then(
          () => {
            copy.textContent = 'Copied';
            window.setTimeout(() => {
              copy.textContent = 'Copy';
            }, 1500);
          },
          () => undefined,
        );
      });
      retry.addEventListener('click', () => begin(m.ask));
      content.append(h('div', { class: 'ad-actions' }, copy, retry));
    }
  };
  const messageEl = (m: Message): HTMLElement => {
    if (m.who === 'you') return h('div', { class: 'ad-msg ad-you' }, h('div', { class: 'ad-bubble' }, m.text));
    if (m.who === 'notice') return h('div', { class: 'ad-msg ad-notice' }, h('div', { class: 'ad-notice-box' }, m.text));
    if (m.who === 'agent') {
      const el = h('div', { class: 'ad-msg ad-agent' }, avatar(), h('div', { class: 'ad-content' }));
      fillAgent(el, m);
      return el;
    }
    return approvalEl(m);
  };
  const approvalEl = (m: ApprovalMessage): HTMLElement => {
    const card = h('div', { class: 'ad-card' });
    card.append(h('div', { class: 'ad-card-head' }, h('span', { class: 'ad-card-dot', 'aria-hidden': 'true' }), 'Needs your answer'));
    if (m.answer !== undefined) {
      card.classList.add('answered');
      card.append(h('p', { class: 'ad-card-a' }, `✓ ${m.answer}`));
      return h('div', { class: 'ad-msg ad-agent' }, avatar(), h('div', { class: 'ad-content' }, card));
    }
    let n = 1;
    const go = h('button', { type: 'button', class: 'ad-other-go' }, 'Continue');
    const skip = h('button', { type: 'button', class: 'ad-skip' }, 'Skip');
    const arm = (): void => {
      go.disabled = !questionsReady(m.questions, m.picks, m.blanks);
    };
    m.questions.forEach((q, i) => {
      const key = String(i);
      card.append(h('p', { class: 'ad-card-q' }, q.prompt));
      if (q.kind === 'blank') {
        const field = h('input', { type: 'text', class: 'ad-blank', placeholder: 'Type the answer…', 'aria-label': q.prompt });
        field.value = m.blanks[key] ?? '';
        field.addEventListener('input', () => {
          m.blanks[key] = field.value;
          arm();
        });
        card.append(field);
        return;
      }
      for (const option of q.options) {
        const on = (m.picks[key] ?? []).includes(option);
        const b = h(
          'button',
          { type: 'button', class: `ad-opt${on ? ' on' : ''}`, 'aria-pressed': on ? 'true' : 'false' },
          h('span', { class: 'ad-opt-n' }, String(n++)),
          h('span', { class: 'ad-opt-text' }, h('strong', {}, option)),
        );
        b.addEventListener('click', () => {
          const cur = m.picks[key] ?? [];
          m.picks[key] = q.kind === 'many' ? (cur.includes(option) ? cur.filter((id) => id !== option) : [...cur, option]) : [option];
          paint();
        });
        card.append(b);
      }
    });
    arm();
    go.addEventListener('click', () => {
      if (questionsReady(m.questions, m.picks, m.blanks)) choose(m, answersOf(m.questions, m.picks, m.blanks));
    });
    skip.addEventListener('click', () => choose(m, ''));
    card.append(h('div', { class: 'ad-card-foot' }, skip, go));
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
      ...[...bucketOf(scene).chats].reverse().map((c) => {
        const b = h('button', { type: 'button', class: `ad-chat${c === chat ? ' on' : ''}` }, c.title);
        b.addEventListener('click', () => {
          if (working()) return;
          if (machine.state === 'asking') machine.send('cancel');
          chat = c;
          bucketOf(scene).current = c.id;
          paint();
        });
        return b;
      }),
    );
  };
  /** What the model is told about the app in front of the person, and what that app holds. */
  const briefNow = (): string => {
    const view = o.board();
    if (view !== undefined) {
      const read = view.agent.service.runner.read();
      const lines = read.ok
        ? read.value.items.map((item) => {
            const name = item.text ?? item.summary ?? item.shape;
            return name !== undefined && name !== '' ? `${item.kind} “${name}”` : item.kind;
          })
        : [];
      if (read.ok && read.value.more > 0) lines.push(`${read.value.more} more`);
      return briefOf('notes', true, lines);
    }
    return briefOf(o.mode(), false, o.session.rows().map((row) => row.source));
  };
  /** The person's words, then the brief, then how they asked it to look. Cut to what the teacher accepts. */
  const told = (text: string, wish = ''): string => {
    const out = [text, briefNow(), ...(wish === '' ? [] : [wish])].join('\n\n');
    return out.length <= 4000 ? out : `${out.slice(0, 3999)}…`;
  };
  /**
   * Shows `next`. A short piece, or any piece after the first, appears at once. A long first piece is typed
   * at about 110 letters a second. Reduced motion shows the whole reply at once.
   */
  const acceptWords = (m: AgentMessage, next: string, streamed: boolean): void => {
    if (next === m.text) return;
    const added = next.length - m.text.length;
    m.text = next;
    if (streamed) m.parts += 1;
    const piece = streamed && (m.parts > 1 || added <= PIECE);
    if (reducedMotion() || piece || next.length <= PIECE) m.shown = m.text.length;
    else kick();
  };
  const kick = (): void => {
    if (frame !== 0 || reducedMotion()) return;
    let last = performance.now();
    const tick = (now: number): void => {
      const step = Math.min(4, Math.max(1, Math.round((LETTERS_A_SECOND * Math.max(0, now - last)) / 1000)));
      last = now;
      let more = false;
      for (const one of everyChat()) {
        for (const m of one.messages) {
          if (m.who !== 'agent' || m.shown >= m.text.length) continue;
          m.shown = Math.min(m.text.length, m.shown + step);
          if (m.shown < m.text.length) more = true;
        }
      }
      paint(true);
      if (more) frame = requestAnimationFrame(tick);
      else {
        frame = 0;
        paint();
      }
    };
    frame = requestAnimationFrame(tick);
  };
  let built = '';
  const signature = (): string => `${chat.id}:${chat.messages.length}:${working() ? machine.state : 'idle'}:${machine.state}`;
  const stick = (): void => {
    if (log.scrollHeight - log.scrollTop - log.clientHeight < 140) log.scrollTop = log.scrollHeight;
  };
  const paint = (soft = false): void => {
    where.textContent = o.board() !== undefined ? 'on the Board' : `on the ${o.mode() === 'graphing3d' ? '3D' : o.mode()} figure`;
    send.hidden = working();
    stop.hidden = !working();
    input.disabled = working();
    const onBoard = o.board() !== undefined;
    options.hidden = !onBoard;
    if (!onBoard) closeOptions();
    // On the Board the thinking level lives in the options menu, so the prompt row stays one line.
    const thinkHome = onBoard ? thinkRow : tools;
    if (think.parentElement !== thinkHome) thinkHome.insertBefore(think, onBoard ? null : options);
    const sig = signature();
    if (soft && sig === built) {
      chat.messages.forEach((m, i) => {
        const node = log.children[i];
        if (m.who === 'agent' && node instanceof HTMLElement) fillAgent(node, m);
      });
      const thinking = log.querySelector('.ad-shimmer');
      if (thinking !== null) thinking.textContent = machine.state === 'drawing' ? 'Drawing…' : 'Thinking…';
      stick();
      return;
    }
    built = sig;
    log.replaceChildren(...(chat.messages.length === 0 ? [emptyEl()] : chat.messages.map(messageEl)), ...(working() ? [thinkingEl()] : []));
    stick();
    model.replaceChildren(...o.ai.options().map((x) => h('option', { value: x.value }, x.label)));
    model.value = o.ai.value();
    think.hidden = o.ai.openaiModel() === undefined;
    thinkRow.hidden = think.hidden;
    think.replaceChildren(...o.ai.efforts().map((x) => h('option', { value: x.id }, x.label)));
    think.value = o.ai.effort();
    paintList();
  };
  const fit = (): void => {
    input.style.height = 'auto';
    input.style.height = `${Math.min(160, input.scrollHeight)}px`;
  };

  // ---- the talk
  const add = (target: Chat, m: Message): void => {
    target.messages.push(m);
    if (target.title === 'New chat' && m.who === 'you') target.title = titleOf(m.text);
  };
  const history = (target: Chat): TeachTurn[] =>
    target.messages.flatMap((m): TeachTurn[] => (m.who === 'you' ? [{ role: 'user', text: m.text }] : m.who === 'agent' && m.text !== '' ? [{ role: 'assistant', text: m.text }] : [])).slice(-10);

  const begin = (text: string): void => {
    if (text === '' || working()) return;
    if (machine.state === 'asking') machine.send('cancel');
    live = chat;
    add(live, { who: 'you', text });
    machine.send('send');
    void askThenWork(text);
  };
  const submit = (): void => {
    const text = input.value.trim();
    if (text === '') return;
    input.value = '';
    fit();
    if (hear.state === 'hearing') {
      speech.prefix = '';
      ear?.stop();
      ear = undefined;
      openEar();
    }
    begin(text);
  };
  const choose = (m: ApprovalMessage, label: string): void => {
    if (machine.state !== 'asking' || m.answer !== undefined) return;
    m.answer = label === '' ? 'As you see fit' : label;
    machine.send('answer');
    void work(told(pending.text, label), o.board(), pending.text);
  };
  /** Asks the model, with this app's context, whether it needs a question. Lines from that turn are not applied. */
  const hearQuestion = async (text: string, instruction?: string): Promise<readonly AgentQuestion[] | 'none'> => {
    const abort = new AbortController();
    run.abort = abort;
    let said = '';
    try {
      const view = o.board();
      let board: { readonly items: readonly unknown[]; readonly more: number; readonly page: string } | undefined;
      if (view !== undefined) {
        const read = view.agent.service.runner.read();
        if (read.ok) board = { items: read.value.items, more: read.value.more, page: read.value.page };
      }
      for await (const ev of streamTeach(
        { mode: o.mode(), script: o.session.save(), t: o.session.time(), text, history: history(live).slice(0, -1), instruction: instruction ?? askInstruction(briefNow(), view !== undefined), ...(board !== undefined ? { board } : {}) },
        abort.signal,
        o.fetch,
        o.ai.extras(),
      )) {
        if ('say' in ev) said += ev.say;
      }
    } catch {
      return 'none';
    } finally {
      if (run.abort === abort) run.abort = undefined;
    }
    if (abort.signal.aborted) return 'none';
    return readAsk(said);
  };
  const askThenWork = async (text: string): Promise<void> => {
    paint();
    let asked = await hearQuestion(text);
    // A picture or an animation on the board is theirs to choose. A reply that does not ask does not get to draw one.
    if (asked === 'none' && o.board() !== undefined && boardNeedsGraphChoice(text)) asked = await hearQuestion(text, graphChoiceInstruction());
    if (asked === 'none' && o.board() !== undefined && boardNeedsGraphChoice(text)) {
      asked = [{ prompt: 'Which graph should I draw?', kind: 'blank', options: [] }];
    }
    if (!working()) return;
    if (asked === 'none') {
      void work(told(text), o.board(), text);
      return;
    }
    if (!machine.send('ask')) return;
    pending.text = text;
    add(live, { who: 'approval', questions: asked, picks: {}, blanks: {}, answer: undefined });
    paint();
  };
  const finish = (last?: Message): void => {
    run.off?.();
    run.off = undefined;
    run.abort = undefined;
    if (last !== undefined) add(live, last);
    if (working()) machine.send('done');
    paint();
  };

  const work = async (text: string, view: BoardView | undefined, ask: string): Promise<void> => {
    paint();
    if (view !== undefined) await onBoard(text, view, ask);
    else await onFigure(text, ask);
  };

  const onBoard = async (text: string, view: BoardView, ask: string): Promise<void> => {
    const service = view.agent.service;
    const seen = service.entries.length === 0 ? 0 : (service.entries[service.entries.length - 1] as AgentEntry).id;
    const reply = emptyReply(ask);
    add(live, reply);
    paint();
    run.off = service.on(() => {
      const fresh = service.entries.filter((e) => e.id > seen && e.who !== 'you');
      const steps = fresh.filter((e) => e.who === 'agent' && isStepLine(e.text)).map((e) => e.text);
      const prose = fresh
        .filter((e) => e.who === 'agent' && !isStepLine(e.text))
        .map((e) => e.text)
        .join('\n\n');
      reply.steps = steps;
      if (steps.length > 0 || prose !== '') acted();
      acceptWords(reply, prose, false);
      reply.note = fresh
        .filter((e) => e.who === 'notice')
        .map((e) => e.text)
        .join(' ');
      paint(true);
    });
    await service.talk(text, allow.checked);
    if (reply.text === '' && reply.note === '' && reply.steps.length === 0) {
      reply.text = 'Done.';
      reply.shown = reply.text.length;
    }
    finish();
  };

  const onFigure = async (text: string, ask: string): Promise<void> => {
    const abort = new AbortController();
    run.abort = abort;
    const reply = emptyReply(ask);
    const turns = history(live).slice(0, -1);
    add(live, reply);
    paint();
    let updated = 0;
    let added = 0;
    let problem = '';
    const instruction = formulaApp(o.mode()) ? editInstruction(o.session.rows().map((row) => row.source), o.mode()) : undefined;
    const figureNote = (): string => {
      const bits: string[] = [];
      if (updated > 0) bits.push(`Updated ${updated} ${updated === 1 ? 'line' : 'lines'}`);
      if (added > 0) bits.push(`Added ${added} ${added === 1 ? 'line' : 'lines'}`);
      if (problem !== '') bits.push(problem);
      return bits.join(' · ');
    };
    try {
      for await (const ev of streamTeach(
        { mode: o.mode(), script: o.session.save(), t: o.session.time(), text, history: turns, ...(instruction !== undefined ? { instruction } : {}) },
        abort.signal,
        o.fetch,
        o.ai.extras(),
      )) {
        if ('say' in ev) acceptWords(reply, reply.text + ev.say, true);
        else if ('lines' in ev) {
          const before = new Map(o.session.rows().map((row) => [row.name, row.source]));
          const r = o.session.applyLines(ev.lines, 'The agent', 'independent', 'model');
          if (r.ok) {
            for (const row of o.session.rows()) {
              const prev = before.get(row.name);
              if (prev === undefined) added += 1;
              else if (prev !== row.source) updated += 1;
            }
            if (ev.lines.some((line) => /\bt\b/.test(line) || line.includes('@clock') || line.includes('state('))) o.session.play();
          } else problem = r.error.message;
          acted();
        } else if ('control' in ev) {
          if (ev.control.op === 'pause') o.session.pause();
          else if (ev.control.op === 'resume') o.session.play();
          else if (ev.control.t !== undefined) void o.session.setTime(ev.control.t);
        } else if ('error' in ev) {
          problem = ev.error.message;
        }
        reply.note = figureNote();
        paint(true);
      }
      if (o.session.rows().some((row) => /\bt\b/.test(row.source) || row.source.includes('@clock') || row.source.includes('state('))) o.session.play();
    } catch {
      if (!abort.signal.aborted) reply.note = 'The agent could not answer.';
    }
    if (reply.text === '' && reply.note === '' && reply.steps.length === 0) {
      reply.text = 'Done.';
      reply.shown = reply.text.length;
    }
    finish();
  };

  // ---- events
  send.addEventListener('click', submit);
  mic.addEventListener('click', () => {
    if (hear.state === 'hearing') {
      stopHearing();
      return;
    }
    if (!hear.send('start')) return;
    speech.prefix = input.value.trim();
    showMic(true);
    openEar();
  });
  stop.addEventListener('click', () => {
    if (!working()) return;
    run.abort?.abort();
    o.board()?.agent.service.stop();
    run.off?.();
    run.off = undefined;
    add(live, { who: 'notice', text: 'Stopped. What it made stays.' });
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
  think.addEventListener('change', () => o.ai.setEffort(think.value));
  optionsBtn.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    optionsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  options.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || panel.hidden) return;
    e.stopPropagation();
    closeOptions();
  });
  const onOutside = (e: PointerEvent): void => {
    if (panel.hidden) return;
    if (e.target instanceof Node && options.contains(e.target)) return;
    closeOptions();
  };
  document.addEventListener('pointerdown', onOutside);
  newChat.addEventListener('click', () => {
    if (working()) return;
    if (machine.state === 'asking') machine.send('cancel');
    const made: Chat = { id: nextId++, title: 'New chat', messages: [] };
    const bucket = bucketOf(scene);
    bucket.chats.push(made);
    bucket.current = made.id;
    chat = made;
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
    followScene() {
      const key = sceneKey();
      if (key === scene) return;
      scene = key;
      const bucket = bucketOf(scene);
      chat = bucket.chats.find((c) => c.id === bucket.current) ?? (bucket.chats[0] as Chat);
      paint();
    },
    dispose() {
      offAi();
      document.removeEventListener('pointerdown', onOutside);
      stopHearing();
      if (frame !== 0) cancelAnimationFrame(frame);
      frame = 0;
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
