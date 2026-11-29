/** The example gallery (.kiro/specs/example-gallery R1 to R3). */
import { afterEach, describe, expect, it } from 'vitest';
import { EXAMPLES, TOPICS, topicOf } from '../src/examples';
import type { Example } from '../src/examples';
import { SECTION_CARDS, createGallery, matches } from '../src/gallery';
import { ThumbQueue } from '../src/thumbs';
import type { Thumb } from '../src/thumbs';
import { RECENT_EXAMPLES, mountLanding } from '../src/landing';
import { mountExamplesPage, studioUrl } from '../src/examples-page';
import { mountStudio } from '../src/studio-page';
import type { Mounted } from '../src/studio-page';
import type { AppModeId } from '@incantly/modes';

let root: HTMLElement | undefined;
let m: Mounted | undefined;
const fresh = (): HTMLElement => {
  root = document.createElement('div');
  document.body.append(root);
  return root;
};
afterEach(() => {
  m?.dispose();
  root?.remove();
  m = undefined;
  root = undefined;
});

/** A queue that draws at once, with no idle wait, and counts its draws. */
const quickQueue = (): { queue: ThumbQueue; drawn: string[] } => {
  const drawn: string[] = [];
  const queue = new ThumbQueue(
    (e) => {
      drawn.push(e.id);
      return Promise.resolve<Thumb>({ kind: 'lines', lines: [e.title] });
    },
    (run) => run(),
  );
  return { queue, drawn };
};

const NEW = ['wave-pendulum-chain', 'wave-light-grid', 'gravity-well-3d', 'gravity-well-2d'];

describe('new examples (R1)', () => {
  it('each opens with every line in each of its apps, and moves with the film (R1, R4.1)', () => {
    for (const id of NEW) {
      const e = EXAMPLES.find((x) => x.id === id) as Example;
      expect(e, id).toBeDefined();
      for (const mode of e.modes) {
        m = mountStudio(fresh(), { raf: () => 1, caf: () => undefined, storage: null, mode });
        m.loadExample(id);
        expect(root?.querySelector('.status')?.textContent, `${id} in ${mode}`).toContain(`${e.lines.length} of ${e.lines.length} lines`);
        expect(m.session.hasClock(), id).toBe(true);
        m.dispose();
        root?.remove();
        m = undefined;
      }
    }
  });

  it('the pendulum chain moves with t, and its echo grows with the coupling (R1.1)', () => {
    m = mountStudio(fresh(), { raf: () => 1, caf: () => undefined, storage: null, mode: 'graphing' });
    m.loadExample('wave-pendulum-chain');
    const bx = (): number => (m?.session.figure.value('B') as { x: number }).x;
    m.session.setTime(0.4);
    const a = bx();
    m.session.setTime(1.1);
    expect(bx()).not.toBeCloseTo(a, 3);
    m.session.submit('κ = 0');
    const noEcho = bx();
    m.session.submit('κ = 1');
    expect(bx()).not.toBeCloseTo(noEcho, 3);
  });

  it('the gravity well bends the ball towards the centre, and more mass bends it more (R1.3, R1.4)', () => {
    m = mountStudio(fresh(), { raf: () => 1, caf: () => undefined, storage: null, mode: 'graphing' });
    m.loadExample('gravity-well-2d');
    const y = (): number => (m?.session.figure.value('ball') as { y: number }).y;
    m.session.setTime(6);
    const light = y();
    expect(light).toBeLessThan(2.2);
    m.session.submit('M = 6');
    m.session.setTime(0);
    m.session.setTime(6);
    expect(y()).toBeLessThan(light);
  });
});

describe('topics and search (R2.2, R2.3)', () => {
  it('every example has a topic in TOPICS, and the new ones are Waves and fields', () => {
    const ids = new Set<string>(TOPICS.map((t) => t.id));
    for (const e of EXAMPLES) expect(ids.has(topicOf(e)), e.id).toBe(true);
    for (const id of NEW) expect(topicOf(EXAMPLES.find((e) => e.id === id) as Example)).toBe('waves');
    expect(topicOf(EXAMPLES.find((e) => e.id === 'physics-ragdoll') as Example)).toBe('bodies');
    expect(topicOf(EXAMPLES.find((e) => e.id === 'physics-flag') as Example)).toBe('cloth');
  });

  it('search finds every word in the title, the topic, the apps or the lines', () => {
    const chain = EXAMPLES.find((e) => e.id === 'wave-pendulum-chain') as Example;
    expect(matches(chain, 'pendulum')).toBe(true);
    expect(matches(chain, 'WAVES graphing')).toBe(true);
    expect(matches(chain, 'Particles')).toBe(true);
    expect(matches(chain, 'pendulum dice')).toBe(false);
  });
});

describe('the gallery (R2)', () => {
  const open = (examples = EXAMPLES): { g: ReturnType<typeof createGallery>; picked: string[]; drawn: string[] } => {
    const picked: string[] = [];
    const { queue, drawn } = quickQueue();
    const g = createGallery({ examples, thumbs: queue, onPick: (e) => picked.push(e.id) });
    fresh().append(g.element);
    return { g, picked, drawn };
  };

  it('groups cards in topic sections of at most eight, with Show all (R2.2, R2.4)', () => {
    const { g } = open();
    const bodies = g.element.querySelector('.ex-section[data-topic="bodies"]') as HTMLElement;
    const total = EXAMPLES.filter((e) => topicOf(e) === 'bodies').length;
    expect(total).toBeGreaterThan(SECTION_CARDS);
    expect(bodies.querySelectorAll('.ex-card').length).toBe(SECTION_CARDS);
    (bodies.querySelector('.ex-more') as HTMLButtonElement).click();
    const again = g.element.querySelector('.ex-section[data-topic="bodies"]') as HTMLElement;
    expect(again.querySelectorAll('.ex-card').length).toBe(total);
    expect(again.querySelector('.ex-more')).toBeNull();
    const order = [...g.element.querySelectorAll<HTMLElement>('.ex-section')].map((s) => s.dataset['topic']);
    expect(order).toEqual(TOPICS.map((t) => t.id).filter((id) => order.includes(id)));
  });

  it('a topic button shows that section only; All shows them all again', () => {
    const { g } = open();
    (g.element.querySelector('.ex-chip[data-topic="waves"]') as HTMLButtonElement).click();
    expect([...g.element.querySelectorAll<HTMLElement>('.ex-section')].map((s) => s.dataset['topic'])).toEqual(['waves']);
    expect(g.element.querySelector('.ex-chip[data-topic="waves"]')?.getAttribute('aria-pressed')).toBe('true');
    (g.element.querySelector('.ex-chip[data-topic="all"]') as HTMLButtonElement).click();
    expect(g.element.querySelectorAll('.ex-section').length).toBeGreaterThan(5);
  });

  it('search shows every match, counts them, and says when nothing matches (R2.3)', () => {
    const { g } = open();
    g.search('rag doll');
    expect([...g.element.querySelectorAll<HTMLElement>('.ex-card')].map((c) => c.dataset['example']).sort()).toEqual(['physics-ragdoll', 'physics-ragdoll-3d']);
    expect(g.element.querySelector('.ex-count')?.textContent).toBe(`2 of ${EXAMPLES.length} examples`);
    g.search('zzzz');
    expect(g.element.querySelector('.ex-empty')?.textContent).toContain('zzzz');
  });

  it('a card shows its apps with their colours, and clicking it picks the example (R2.1, R2.6)', () => {
    const { g, picked } = open();
    g.search('gravity well');
    const card = g.element.querySelector('.ex-card[data-example="gravity-well-2d"]') as HTMLButtonElement;
    expect([...card.querySelectorAll<HTMLElement>('.ex-mode')].map((b) => b.dataset['mode'])).toEqual(['graphing', 'classic']);
    card.click();
    expect(picked).toEqual(['gravity-well-2d']);
  });

  it('pictures are drawn once a page, one at a time, and kept (R2.5)', async () => {
    const few = EXAMPLES.slice(0, 3);
    const { g, drawn } = open(few);
    await Promise.resolve();
    await Promise.resolve();
    const before = drawn.length;
    g.setExamples(few);
    await Promise.resolve();
    expect(drawn.length).toBe(before);
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it('a card that left the screen before its turn is not drawn', async () => {
    const drawn: string[] = [];
    const later: (() => void)[] = [];
    const queue = new ThumbQueue(
      (e) => {
        drawn.push(e.id);
        return Promise.resolve<Thumb>({ kind: 'lines', lines: [] });
      },
      (run) => later.push(run),
    );
    queue.request(EXAMPLES[0] as Example, () => false, () => undefined);
    queue.request(EXAMPLES[1] as Example, () => true, () => undefined);
    while (later.length > 0) {
      await (later.shift() as () => void)();
      await Promise.resolve();
    }
    expect(drawn).toEqual([EXAMPLES[1]?.id]);
  });
});

describe('where the gallery shows (R3)', () => {
  it('the studio has an Examples button that opens the gallery, and a card loads the example (R3.2)', () => {
    m = mountStudio(fresh(), { raf: () => 1, caf: () => undefined, storage: null, mode: 'geometry' });
    expect(root?.querySelector('select.examples')).toBeNull();
    const dialog = root?.querySelector('dialog.ex-dialog') as HTMLDialogElement;
    (root?.querySelector('button.examples') as HTMLButtonElement).click();
    expect(dialog.open).toBe(true);
    (dialog.querySelector('.ex-chip[data-topic="bodies"]') as HTMLButtonElement).click();
    (dialog.querySelector('.ex-card[data-example="physics-ragdoll"]') as HTMLButtonElement).click();
    expect(dialog.open).toBe(false);
    expect(root?.querySelector('.status')?.textContent).toContain('rag doll');
  });

  it('the landing page links to the examples page and shows the recent examples; a card opens the studio with it (R3.1)', () => {
    const started: [AppModeId | undefined, string | undefined][] = [];
    mountLanding(fresh(), { onStart: (mode, example) => started.push([mode, example]) });
    expect(root?.querySelector('.theme-site')).not.toBeNull();
    expect((root?.querySelector('a.land-examples-btn') as HTMLAnchorElement).getAttribute('href')).toBe('./examples.html');
    expect(root?.querySelector('.ex-search')).toBeNull();
    const recent = [...(root?.querySelectorAll<HTMLElement>('.land-recent .ex-card') ?? [])].map((c) => c.dataset['example']);
    expect(recent).toEqual([...RECENT_EXAMPLES]);
    (root?.querySelector('.land-recent .ex-card[data-example="gravity-well-3d"]') as HTMLButtonElement).click();
    expect(started).toEqual([['graphing3d', 'gravity-well-3d']]);
  });

  it('the landing has a tile per app, a panel per part, the principles and a closing Start (studio-landing R3)', () => {
    const started: (AppModeId | undefined)[] = [];
    mountLanding(fresh(), { onStart: (mode) => started.push(mode) });
    expect([...(root?.querySelectorAll<HTMLElement>('.land-tile') ?? [])].map((t) => t.dataset['mode'])).toEqual(['graphing', 'geometry', 'graphing3d', 'probability', 'scientific', 'cas', 'notes', 'classic']);
    expect(root?.querySelectorAll('.land-panel').length).toBe(8);
    expect(root?.querySelectorAll('.land-card').length).toBe(4);
    expect(root?.querySelector('.land-closing h2')?.textContent).toBe('Try Incantly now.');
    (root?.querySelector('.land-tile[data-mode="graphing3d"]') as HTMLButtonElement).click();
    expect(started).toEqual(['graphing3d']);
  });

  it('the examples page has the whole gallery, opens on ?topic=, and a card goes to the studio (studio-landing R4)', () => {
    const opened: string[] = [];
    const g = mountExamplesPage(fresh(), { open: (e) => opened.push(studioUrl(e)), search: '?topic=bodies' });
    expect(root?.querySelector('.examples-page .ex-search')).not.toBeNull();
    expect([...(root?.querySelectorAll<HTMLElement>('.ex-section') ?? [])].map((s) => s.dataset['topic'])).toEqual(['bodies']);
    (root?.querySelector('.ex-card[data-example="physics-ragdoll"]') as HTMLButtonElement).click();
    expect(opened).toEqual(['./?mode=geometry&example=physics-ragdoll']);
    g.destroy();
  });
});
