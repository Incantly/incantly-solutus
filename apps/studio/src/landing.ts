/**
 * The first page of the studio (`.kiro/specs/studio-landing`). Each part shows that app itself, running one of the
 * studio's examples. A `?mode=`, `?start`, or shared `#f=` address never shows this page: `main.ts` opens the studio.
 */
import type { AppModeId } from '@incantly/modes';
import { onCasEngine } from '@incantly/kernel';
import { createApp } from '@incantly/sdk';
import type { MountedApp, UiOptions } from '@incantly/sdk';
import { createBoard } from '@incantly/board';
import { EXAMPLES, TOPICS } from './examples';
import { createGallery } from './gallery';
import { loadCasEngine, onCasAnswer } from './registry';

export interface LandingOptions {
  /** Opens the studio. With no mode, the whole studio (Classic); with an example, that example loaded. */
  onStart(mode?: AppModeId, example?: string): void;
}

interface Part {
  readonly title: string;
  readonly purpose: string;
  readonly text: string;
  readonly mode?: AppModeId;
  /** The app the stage runs. The Board stage is the board, not a figure. */
  readonly show: AppModeId | 'board';
  readonly example?: string;
  readonly script?: string;
  /** Geometry's tool strip would cover the figure, so that stage only shows the construction. */
  readonly readOnly?: boolean;
  /** Exact algebra waits for the engine, then the figure is drawn again. */
  readonly algebra?: boolean;
}

const QUIET: Partial<UiOptions> = {
  menu: false,
  undoRedo: false,
  clockBar: false,
  zoomButtons: false,
  resetButton: false,
  dragPoints: true,
  panAndZoom: true,
  fileFeatures: false,
  borderColor: 'none',
  background: '#ffffff',
};

/** A circle and its tangent: the figure a spoken lesson draws (the embed demo's first figure). */
const LESSON = ['@view -5 5 -3.5 3.5', 'c = Circle((0, 0), 2)', 'P = PointOn(c, 0.6)', 'T = Tangent(P, c)'].join('\n');
/** The algebra example's visible lines: the factor, the roots, and the circle. The heavy factorisations stay out of this page. */
const ALGEBRA = [
  'p = Expr(x^2 - 5x + 6)',
  'fp = Factor(p)',
  'label = FormulaText(fp) with at = (-6, 4), anchor = nw, size = 22',
  'circ = Expr(x^2 + y^2 == 9) with plot = true',
].join('\n');

const linesOf = (id: string): string => EXAMPLES.find((e) => e.id === id)?.lines.join('\n') ?? '';

/** The algebra engine arrives after the figure. Recompute what was waiting, and paint. */
const settleAlgebra = (app: MountedApp): (() => void) => {
  let dead = false;
  const refresh = (): void => {
    if (dead) return;
    const ids = app.figure.objects().filter((o) => !o.cell.defined && o.cell.reason === 'pending').map((o) => o.id);
    if (ids.length === 0) return;
    app.figure.recompute(ids);
    app.figure.flush();
    app.screen.paint();
  };
  const stop = onCasAnswer(refresh);
  onCasEngine(refresh);
  return () => {
    dead = true;
    stop();
  };
};

const PARTS: readonly Part[] = [
  {
    title: 'A spoken lesson',
    purpose: 'talk, and the figure is drawn',
    text: 'Ask in words. The teacher draws the figure as it speaks, then asks you a question.',
    show: 'geometry',
    script: LESSON,
    readOnly: true,
  },
  {
    title: 'Graphing',
    purpose: 'draw functions',
    text: 'The curve, its derivative, and the shaded area. Drag a slider and the picture moves.',
    show: 'graphing',
    example: 'functions',
    mode: 'graphing',
  },
  {
    title: 'Geometry',
    purpose: 'build and measure',
    text: 'A triangle, the circle on one side, and the height. Drag a corner and the measures follow.',
    show: 'geometry',
    example: 'geometry',
    readOnly: true,
    mode: 'geometry',
  },
  {
    title: 'Scientific',
    purpose: 'calculate with keys',
    text: 'Each row keeps what you typed and the result, as a fraction or a decimal.',
    show: 'scientific',
    example: 'sci-fractions',
    mode: 'scientific',
  },
  {
    title: 'Probability',
    purpose: 'explore chance',
    text: 'A distribution with the chance shaded, and a chart of a sample beside it.',
    show: 'probability',
    example: 'probability',
    mode: 'probability',
  },
  {
    title: 'Board',
    purpose: 'write and draw',
    text: 'The page and the pen. Open it to write and to put a live graph on the page.',
    show: 'board',
    mode: 'notes',
  },
  {
    title: '3D',
    purpose: 'space and surfaces',
    text: 'A solid you can turn, and the face where a plane cuts it.',
    show: 'graphing3d',
    example: 'cube-slice',
    mode: 'graphing3d',
  },
  {
    title: 'CAS',
    purpose: 'exact algebra',
    text: 'Factor and solve, and the result stays exact.',
    show: 'classic',
    script: ALGEBRA,
    algebra: true,
    mode: 'cas',
  },
  {
    title: 'Classic',
    purpose: 'everything',
    text: 'The list and the graph together. This is the studio Start opens.',
    show: 'classic',
    example: 'functions',
    mode: 'classic',
  },
];

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...kids);
  return node;
};

interface Live {
  destroy(): void;
}

/** The newest examples, shown as a row of cards; the rest are on the examples page (studio-landing R3, R4). */
export const RECENT_EXAMPLES: readonly string[] = ['wave-pendulum-chain', 'gravity-well-3d', 'physics-ragdoll', 'wave-light-grid'];

/** The rules the product keeps, in place of quotes (studio-landing R3). */
const PRINCIPLES: readonly (readonly [string, string])[] = [
  ['One line, one change.', 'Each line makes or changes one object. A wrong line changes nothing and says what to fix.'],
  ['Real time.', 'A line applies in under a millisecond, and the figure keeps 60 frames a second while it moves.'],
  ['The script is the file.', 'A figure is saved as its lines, so it replays, edits and shares exactly.'],
  ['Safe by design.', 'No code runs from a figure or a file. A shared figure can only draw.'],
];

/** The apps, as tiles under the hero. */
const TILES: readonly (readonly [AppModeId, string, string])[] = [
  ['graphing', 'Graphing', 'functions'],
  ['geometry', 'Geometry', 'build and measure'],
  ['graphing3d', '3D', 'space and surfaces'],
  ['probability', 'Probability', 'chance and data'],
  ['scientific', 'Scientific', 'calculate'],
  ['cas', 'CAS', 'exact algebra'],
  ['notes', 'Board', 'write and draw'],
  ['classic', 'Classic', 'everything'],
];

/** A window frame with its three dots and a title, round a live stage or some text. */
const windowFrame = (title: string, body: HTMLElement, cls = ''): HTMLElement =>
  h('div', { class: `land-window ${cls}`.trim() }, h('div', { class: 'land-window-bar' }, h('span', { class: 'land-dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('span', {}, title)), body);

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** Fills `root` with the landing page. Start and Open close these views and call `onStart`. */
export function mountLanding(root: HTMLElement, options: LandingOptions): void {
  const { onStart } = options;
  const live: Live[] = [];
  let closed = false;
  const close = (mode?: AppModeId, example?: string): void => {
    if (closed) return;
    closed = true;
    for (const one of live) one.destroy();
    recent.destroy();
    onStart(mode, example);
  };
  // the newest examples; the examples page has them all (.kiro/specs/example-gallery R3.1)
  const recent = createGallery({
    examples: RECENT_EXAMPLES.map((id) => EXAMPLES.find((e) => e.id === id)).filter((e): e is (typeof EXAMPLES)[number] => e !== undefined),
    plain: true,
    onPick: (e) => close(e.modes[0], e.id),
  });
  const open = (slot: HTMLElement, part: Part): void => {
    if (part.show === 'board') {
      const made = createBoard({ container: slot, canvas2dOnly: true, onError: () => undefined });
      if (!made.ok) return;
      const board = made.value;
      if (closed) board.dispose();
      else live.push({ destroy: () => board.dispose() });
      return;
    }
    const script = part.script ?? (part.example === undefined ? '' : linesOf(part.example));
    if (part.algebra === true) void loadCasEngine();
    void createApp({
      container: slot,
      mode: part.show,
      script,
      readOnly: part.readOnly === true,
      size: { width: 'fill', height: 'fill' },
      ui: QUIET,
    }).then((app) => {
      if (closed) {
        app.destroy();
        return;
      }
      const stop = part.algebra === true ? settleAlgebra(app) : undefined;
      live.push({ destroy: () => { stop?.(); app.destroy(); } });
    }, () => undefined);
  };
  const stage = (part: Part, now: boolean): HTMLElement => {
    const slot = h('div', { class: 'land-slot' });
    const box = h('div', { class: 'land-stage' }, slot);
    box.setAttribute('aria-label', part.title);
    const run = (): void => open(slot, part);
    if (now) run();
    else {
      const watch = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        watch.disconnect();
        run();
      }, { rootMargin: '240px' });
      watch.observe(box);
    }
    return box;
  };
  const pill = (label: string, cls: string, run: () => void): HTMLButtonElement => {
    const b = h('button', { type: 'button', class: `land-pill ${cls}` }, label);
    b.addEventListener('click', run);
    return b;
  };
  const link = (label: string, run: () => void, mode?: AppModeId): HTMLButtonElement => {
    const b = h('button', { type: 'button', class: 'land-link' }, label);
    if (mode !== undefined) b.dataset['mode'] = mode;
    b.addEventListener('click', run);
    return b;
  };

  // the hero: the spoken lesson, live, with the sentence and its lines in a second window
  const lesson = PARTS[0] as Part;
  const said = h(
    'div',
    { class: 'land-said' },
    h('p', { class: 'land-said-who' }, 'Teacher'),
    h('p', { class: 'land-said-text' }, '“Take a circle of radius 2, and a point on it. Now show its tangent.”'),
    h('p', { class: 'land-said-who' }, 'Lines'),
    h('pre', {}, LESSON.split('\n').filter((l) => !l.startsWith('@')).join('\n')),
    h('p', { class: 'land-said-note' }, 'Each line applied in under 1 ms'),
  );
  const hero = h(
    'section',
    { class: 'land-hero' },
    h('h1', {}, 'Incantly is a live blackboard for maths and science.'),
    h('div', { class: 'land-cta' }, pill('Start ↓', 'light land-start', () => close()), h('a', { class: 'land-pill dark', href: './examples.html' }, 'See examples →')),
    h('div', { class: 'land-frame' }, windowFrame('Incantly Studio', stage(lesson, true), 'big'), windowFrame('Spoken lesson', said, 'small')),
  );

  const tiles = h(
    'section',
    { class: 'land-tiles-wrap' },
    h('p', { class: 'land-center' }, 'One formula language for every lesson'),
    h(
      'div',
      { class: 'land-tiles' },
      ...TILES.map(([mode, name, what]) => {
        const b = h('button', { type: 'button', class: 'land-tile', 'data-mode': mode }, h('strong', {}, name), h('span', {}, what));
        b.addEventListener('click', () => close(mode));
        return b;
      }),
    ),
  );

  const panels = h('div', { class: 'land-panels' });
  for (const part of PARTS.slice(1)) {
    const go = part.mode === undefined ? (): void => close() : (): void => close(part.mode);
    panels.append(
      h(
        'article',
        { class: 'land-panel' },
        h('h2', {}, `${capital(part.purpose)}. `, h('span', {}, part.text)),
        link(part.mode === undefined ? 'Open the studio →' : `Open ${part.title} →`, go, part.mode),
        h('div', { class: 'land-frame flat' }, windowFrame(part.title, stage(part, false), 'big')),
      ),
    );
  }

  const principles = h(
    'section',
    { class: 'land-principles' },
    h('h2', { class: 'land-big' }, 'A figure is a few lines.'),
    h('div', { class: 'land-cards' }, ...PRINCIPLES.map(([title, text]) => h('div', { class: 'land-card' }, h('h3', {}, title), h('p', {}, text)))),
  );

  const recentSection = h('section', { class: 'land-recent' }, h('h2', {}, 'Recent examples'), recent.element, h('a', { class: 'land-link', href: './examples.html' }, 'View all examples →'));

  const closing = h('section', { class: 'land-closing' }, h('h2', {}, 'Try Incantly now.'), pill('Start', 'light land-start', () => close()));

  const column = (title: string, ...items: HTMLElement[]): HTMLElement => h('div', { class: 'land-col' }, h('h4', {}, title), ...items);
  const footer = h(
    'footer',
    { class: 'land-footer' },
    h(
      'div',
      { class: 'land-cols' },
      column('Apps', ...TILES.map(([mode, name]) => link(name, () => close(mode), mode))),
      column('Examples', ...['waves', 'bodies', 'liquids', 'cloth', 'space', 'motion'].map((t) => h('a', { href: `./examples.html?topic=${t}` }, TOPICS.find((x) => x.id === t)?.title ?? t))),
      column('Build with it', h('a', { href: './embed.html' }, 'Embed a figure'), h('a', { href: './notes.html' }, 'Figures in notes')),
      column('Project', h('a', { href: 'https://github.com/Incantly/incantly-solutus' }, 'Source code'), h('a', { href: 'https://github.com/Incantly/incantly-solutus/blob/main/LICENSE' }, 'Licence')),
    ),
    h('p', { class: 'land-legal' }, '© 2026 Incantly'),
  );

  const page = h(
    'div',
    { class: 'landing theme-site' },
    h(
      'header',
      { class: 'land-bar' },
      h('div', { class: 'brand' }, h('span', { class: 'logo', 'aria-hidden': 'true' }, '∿'), h('span', { class: 'brand-name' }, 'Incantly')),
      h('nav', { class: 'land-nav' }, h('a', { class: 'land-nav-link land-examples-btn', href: './examples.html' }, 'Examples'), pill('Start', 'light small land-start', () => close())),
    ),
    hero,
    tiles,
    panels,
    principles,
    recentSection,
    closing,
    footer,
  );
  root.replaceChildren(page);
}
