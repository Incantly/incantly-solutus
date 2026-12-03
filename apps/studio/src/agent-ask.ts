/**
 * What the agent is told about the open app, and the questions it may send back (.kiro/specs/agent-dock R8).
 * The questions are the model's own: it chooses how many, and for each whether the person picks one option,
 * any that apply, or fills in a blank. Nothing here is a fixed question. No DOM.
 */

/** A line the board agent wrote for one action, not the reply itself. */
export const isStepLine = (text: string): boolean => /^(Drew an? \S+|Wrote “|Made a figure|Marked it|Pointed at it|Moved a shape|Changed a shape|Deleted a shape|Moved the view|Went to a page|Did \S+)/.test(text);

/** Consecutive copies become one line, "Drew a stroke × 5". */
export function foldSteps(lines: readonly string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const prev = out[out.length - 1];
    if (prev === undefined) {
      out.push(line);
      continue;
    }
    const times = /^(.*) × (\d+)$/.exec(prev);
    const base = times?.[1] ?? prev;
    const n = times !== null ? Number(times[2]) : 1;
    if (base === line) out[out.length - 1] = `${line} × ${n + 1}`;
    else out.push(line);
  }
  return out;
}

const KIND: Readonly<Record<string, string>> = {
  ellipse: 'ellipse',
  triangle: 'triangle',
  rect: 'rectangles',
  diamond: 'diamonds',
  star: 'stars',
  line: 'lines',
  sticky: 'notes',
  frame: 'frames',
  arrow: 'arrows',
  stroke: 'strokes',
  shape: 'shapes',
};

/** The kinds a closed row names, in the order they first appear: "ellipse, arrows, labels". */
export function stepSummary(lines: readonly string[]): string {
  const kinds: string[] = [];
  const add = (kind: string): void => {
    if (!kinds.includes(kind)) kinds.push(kind);
  };
  for (const line of lines) {
    const drew = /^Drew an? ([a-z]+)/i.exec(line);
    const word = drew?.[1];
    if (word !== undefined) add(KIND[word] ?? word);
    else if (line.startsWith('Wrote')) add('labels');
    else if (line.startsWith('Moved')) add('moves');
    else if (line.startsWith('Made a figure')) add('figure');
    else if (line.startsWith('Marked')) add('marks');
    else if (line.startsWith('Deleted')) add('deletes');
    else if (line.startsWith('Changed')) add('edits');
    else if (line.startsWith('Went')) add('pages');
  }
  return kinds.slice(0, 4).join(', ');
}

/** "17 steps · ellipse, arrows, labels". */
export function stepsLabel(count: number, lines: readonly string[]): string {
  const n = `${count} ${count === 1 ? 'step' : 'steps'}`;
  const kinds = stepSummary(lines);
  return kinds === '' ? n : `${n} · ${kinds}`;
}

/** How the person answers one question the agent wrote. */
export type AskKind = 'one' | 'many' | 'blank';

/** One question the agent decided to ask. `options` is empty for a blank. */
export interface AgentQuestion {
  readonly prompt: string;
  readonly kind: AskKind;
  readonly options: readonly string[];
}

const APP: Readonly<Record<string, readonly [string, string]>> = {
  notes: ['Board', 'You see the shapes and the groups, and you keep new things in the free space.'],
  graphing: ['Graphing', 'You see the functions, the sliders and the view window. Use only graphing commands.'],
  geometry: ['Geometry', 'You see the points, the lines and the circles. Use only geometry commands.'],
  graphing3d: ['3D', 'You see the solids, the surfaces and the camera. Use only 3D commands.'],
  cas: ['CAS', 'You see the rows and their results. Use only CAS commands.'],
  classic: ['Classic', 'You see the objects. Use only the commands Classic allows.'],
  scientific: ['Scientific', 'You see the objects. Use only the commands Scientific allows.'],
  probability: ['Probability', 'You see the objects. Use only the commands Probability allows.'],
};

const clip = (text: string, n: number): string => (text.length <= n ? text : `${text.slice(0, n - 1)}…`);

/** Classic, Graphing, Geometry and 3D: a change rewrites the line that is already there. */
const FORMULA_APP = new Set(['classic', 'graphing', 'geometry', 'graphing3d']);

export const formulaApp = (mode: string): boolean => FORMULA_APP.has(mode);

/**
 * What this app actually draws. A function of one variable is invisible in the space view, and an animation that
 * never starts the film sits still.
 */
const SHOW: Readonly<Record<string, string>> = {
  graphing3d:
    'This is the space view. f(x) = sin(x) is not drawn here, and a point with two numbers is not drawn. A graph is c = Curve(u, sin(u), 0, u, -6, 6). A surface is f(x, y) = sin(x). Never name an object x, y, z, t, s or step. A walk or a creature stays near the origin, or it leaves the picture. Copy these lines and keep calling draw until the camera line is there: gait = 8 t, walk = 1.6 sin(t), body = Sphere((walk, 0, 0.32), 0.22), head = Sphere((walk + 0.42, 0, 0.38), 0.12), tail = Segment((walk - 0.18, 0, 0.26), (walk - 0.9, 0.25 sin(gait), 0.1)), hipL = (walk + 0.12, 0.12, 0.18), footL = (walk + 0.12 + 0.28 sin(gait), 0.32, 0), legL = Segment(hipL, footL), and the other three legs the same way half a cycle apart, body with color = green, Hide the helper points, space with target = (0, 0, 0.3), azimuth = 25deg, elevation = 18deg, zoom = 1.6.',
  classic:
    'When they ask for an animation, move the object with t and call resume so the film plays. A ball thrown at an angle is v = 8, angle = 45deg, ball = (v cos(angle) t, v sin(angle) t - 4.9 t^2), ball with color = red, Trace(ball).',
  graphing: 'When they ask for an animation, move the object with t and call resume so the film plays.',
  geometry: 'When they ask for an animation, move the object with t and call resume so the film plays.',
};

/**
 * The instruction for a turn that may change the figure. A line that keeps an existing name replaces that object.
 * The lines already there are listed, and the whole instruction stays within what the teach route accepts.
 */
export function editInstruction(sources: readonly string[], mode = ''): string {
  const scene = SHOW[mode] ?? '';
  const rule =
    "When they ask to change a formula or an object that is already in the figure, call draw with a line that keeps that object's name. A line whose name is already there replaces that object, and what is on screen updates. Do not add a second object for a change. Leave every other line as it is. Add a new name only when they ask for something new.";
  const head = scene === '' ? `${rule}\nThe lines already in the figure:` : `${scene}\n${rule}\nThe lines already in the figure:`;
  const kept: string[] = [];
  for (const source of sources) {
    const line = source.replace(/\s+/g, ' ').trim();
    if (line === '') continue;
    const next = `${head}\n${[...kept, line].join('\n')}`;
    if (next.length > 2000) break;
    kept.push(line);
    if (kept.length === 12) break;
  }
  const bare = scene === '' ? rule : `${scene}\n${rule}`;
  return kept.length === 0 ? bare : `${head}\n${kept.join('\n')}`;
}

/**
 * A short brief for the model: which app this is, what that app is for, and what is in it now.
 * `inventory` is one line per thing already there.
 */
export function briefOf(mode: string, onBoard: boolean, inventory: readonly string[]): string {
  const known = onBoard ? APP['notes'] : APP[mode];
  const [name, about] = known ?? [mode === '' ? 'this app' : mode, 'You see what is here now.'];
  const lines = inventory
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '')
    .slice(0, 8);
  const body = lines.length === 0 ? 'nothing yet' : lines.join(' · ');
  return clip(`App: ${name}. ${about} What is here now: ${body}.`, 700);
}

/**
 * The instruction for the turn that only asks, if it needs to. The questions are the model's, about this app.
 * It calls no tool on this turn.
 */
/**
 * A board request for a picture or an animation, when they have not already written the picture.
 * A named formula (`f(x) =`, `Curve(`, `Sphere(`) is the picture, so it is not asked again.
 */
export function boardNeedsGraphChoice(text: string): boolean {
  if (!/\b(graphs?|plots?|pictures?|representations?|2d|3d|animat\w*|figures?|visuali[sz]e)\b/i.test(text)) return false;
  return !/\b(f\s*\(|curve\s*\(|sphere\s*\(|surface\s*\()/i.test(text);
}

export function askInstruction(brief: string, onBoard = false): string {
  const choose = onBoard
    ? '\nOn the board, a graph, a picture in 2D or 3D, or an animation is for them to choose. When they have not already named the exact picture, ask which graph, and write the options about what they asked for. Do not reply {"ask":null} then, and do not choose a graph yourself. When they have named the picture, or this message is the picture they chose, reply {"ask":null}.'
    : '';
  return `${brief}
This turn only decides whether you need to ask. Call no tool and change nothing.
If you can do what they asked with what you already know, reply with only {"ask":null}.
If you need them to decide something first, reply with only a JSON object, and nothing else. You write the questions. There is no fixed list. Each question is one of three kinds: "one" (they pick a single option), "many" (they tick any that apply) or "blank" (they fill in the answer). At most 3 questions, and each option list has at most 6 entries. Ask only what this app needs.${choose}
{"ask":[{"prompt":"the question","kind":"one","options":["first","second"]},{"prompt":"the blank","kind":"blank"}]}`;
}

/** The instruction when a picture was asked for and the first reply did not ask. It may only ask. */
export function graphChoiceInstruction(): string {
  return `Reply with only a JSON object, and nothing else. Ask which graph they want for what they just said. One question, kind "one", with 3 to 5 options about that topic, not a different topic.
{"ask":[{"prompt":"Which graph?","kind":"one","options":["first","second","third"]}]}`;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const asKind = (v: unknown, options: readonly string[]): AskKind | undefined => {
  if (v === 'one' || v === 'many' || v === 'blank') return v;
  if (options.length === 0) return 'blank';
  return 'one';
};

/** The agent's reply, when this turn was only the question. `none` means it will just do the work. */
export function readAsk(text: string): readonly AgentQuestion[] | 'none' {
  const raw = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return 'none';
  let value: unknown;
  try {
    value = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return 'none';
  }
  if (!isObject(value) || !Object.hasOwn(value, 'ask')) return 'none';
  const ask = value['ask'];
  if (ask === null) return 'none';
  if (!Array.isArray(ask)) return 'none';
  const questions: AgentQuestion[] = [];
  for (const item of ask) {
    if (!isObject(item) || questions.length >= 3) continue;
    const prompt = typeof item['prompt'] === 'string' ? item['prompt'].replace(/\s+/g, ' ').trim() : '';
    if (prompt === '' || prompt.length > 240) continue;
    const options = Array.isArray(item['options'])
      ? item['options']
          .filter((o): o is string => typeof o === 'string')
          .map((o) => o.replace(/\s+/g, ' ').trim())
          .filter((o) => o !== '' && o.length <= 80)
          .slice(0, 6)
      : [];
    const kind = asKind(item['kind'], options);
    if (kind === undefined) continue;
    if (kind !== 'blank' && options.length < 2) continue;
    questions.push({ prompt: prompt.slice(0, 240), kind, options: kind === 'blank' ? [] : options });
  }
  return questions.length === 0 ? 'none' : questions;
}

/** What the person answered, in the agent's own words, for the turn that does the work. */
export function answersOf(questions: readonly AgentQuestion[], picks: Readonly<Record<string, readonly string[]>>, blanks: Readonly<Record<string, string>>): string {
  const bits: string[] = [];
  questions.forEach((q, i) => {
    const key = String(i);
    if (q.kind === 'blank') {
      const typed = (blanks[key] ?? '').trim();
      if (typed !== '') bits.push(`${q.prompt} ${typed}.`);
      return;
    }
    const chosen = picks[key] ?? [];
    if (chosen.length > 0) bits.push(`${q.prompt} ${chosen.join(', ')}.`);
  });
  return bits.join(' ');
}

/** A "one" has a single pick and a blank has text. Ticks on a "many" are optional. */
export function questionsReady(questions: readonly AgentQuestion[], picks: Readonly<Record<string, readonly string[]>>, blanks: Readonly<Record<string, string>>): boolean {
  return questions.every((q, i) => {
    const key = String(i);
    if (q.kind === 'many') return true;
    if (q.kind === 'blank') return (blanks[key] ?? '').trim() !== '';
    return (picks[key]?.length ?? 0) === 1;
  });
}
