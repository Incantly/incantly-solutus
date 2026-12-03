/**
 * Which agent the studio's Board mode uses (server design 8, R7.2; .kiro/specs/board-openai R2): the server's, when
 * `GET /v1/health` answers and a model is ready, else the scripted demo agent labelled "no AI". The board opens at once
 * with the demo agent; when the probe finds a ready server, the board talks to it (its origin is `VITE_API_BASE`,
 * empty in development where the Vite server proxies `/v1`) and the label changes. A circle sends a picture of the circled area (the board draws it
 * 512 pixels at most), which the server hands to its vision models; the demo agent ignores it.
 *
 * `studioBoardAgent` adds the model picker: Free models, or an OpenAI model with the person's key. Each request asks the
 * AI choice what to send, so a choice changed while the board is open is used by the next request.
 */
import { httpAgentTransport } from '@incantly/board';
import type { AgentOption, AgentPicker, BoardAgentEvent, BoardAgentTransport, BoardView } from '@incantly/board';
import { API_BASE } from './api-base';
import type { AiChoice } from './ai-choice';
import { DEMO_LABEL, demoAgentTransport } from './board-demo-agent';
import type { ServerHealth } from './server';

/** The line under the panel's title when the server's free models are the agent. */
export const AI_LABEL = 'Free AI models; check what it draws';

/** The `agent` option the board is made with: the scripted demo agent, labelled as such. */
export function boardAgentOption(): AgentOption {
  return { transport: demoAgentTransport, vision: true, label: DEMO_LABEL };
}

const labelEl = (view: BoardView): Element | null => view.element.querySelector('.ib-agent-demo');

/** Gives a board the server's agent when the probe found a model ready; otherwise the demo agent stays. */
export function connectBoardAgent(view: BoardView, health: ServerHealth | undefined): void {
  if (health?.ready !== true) return;
  view.agent.service.setTransport(httpAgentTransport(API_BASE));
  const label = labelEl(view);
  if (label !== null) label.textContent = AI_LABEL;
}

/** The board's agent with a model picker: the option to make the board with, and `connect` once the probe answers. */
export interface StudioBoardAgent {
  readonly option: AgentOption;
  /** The board made with `option`: from now on its panel's label follows the choice. */
  attach(view: BoardView): void;
  /** The probe's answer (undefined: no server). Keeps the panel's label in step with the choice from now on. */
  connect(view: BoardView, health: ServerHealth | undefined): void;
  dispose(): void;
}

const failure = (kind: string, message: string): BoardAgentEvent => ({ error: { kind, message } });

export function studioBoardAgent(ai: AiChoice, fetchImpl?: typeof fetch): StudioBoardAgent {
  // what the probe said; undefined until it answers, and when no server answers
  const known: { health: ServerHealth | undefined; view: BoardView | undefined } = { health: undefined, view: undefined };
  // the probe's end: an OpenAI request made before it waits for it (the probe gives up after 1.5 s)
  let probed: () => void = () => undefined;
  const settled = new Promise<void>((resolve) => {
    probed = resolve;
  });
  const http = httpAgentTransport(API_BASE, fetchImpl ?? ((input, init) => fetch(input, init)), () => ai.extras());
  const transport: BoardAgentTransport = async function* (request, signal) {
    if (ai.openaiModel() !== undefined) {
      // the server may have its own key: its answer is known only after the probe
      await settled;
      const blocked = ai.blocked();
      if (blocked !== undefined) {
        yield failure('key_missing', blocked);
        return;
      }
      if (known.health === undefined) {
        yield failure('agent_unavailable', 'The AI server is not running, so OpenAI cannot be asked.');
        return;
      }
      yield* http(request, signal);
      return;
    }
    if (known.health?.ready === true) yield* http(request, signal);
    else yield* demoAgentTransport(request, signal);
  };
  const label = (): string => {
    const model = ai.openaiModel();
    if (model === undefined) return known.health?.ready === true ? AI_LABEL : DEMO_LABEL;
    return ai.blocked() ?? ai.label();
  };
  const paint = (): void => {
    const el = known.view === undefined ? null : labelEl(known.view);
    if (el !== null) el.textContent = label();
  };
  const picker: AgentPicker = {
    label: 'Model',
    options: () => ai.options(),
    value: () => ai.value(),
    onChange: (v) => ai.set(v),
    subscribe: (fn) => ai.subscribe(fn),
  };
  const off = ai.subscribe(paint);
  return {
    option: { transport, vision: true, label: DEMO_LABEL, picker },
    attach(view) {
      known.view = view;
      paint();
    },
    connect(view, health) {
      known.view = view;
      known.health = health;
      if (health?.openai !== undefined) ai.setServer(health.openai.models, health.openai.keySet);
      probed();
      paint();
    },
    dispose: off,
  };
}
