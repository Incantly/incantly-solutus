/**
 * The example gallery (.kiro/specs/example-gallery R2): cards with a picture, grouped in topic sections, a search box,
 * topic buttons and Show all. The landing page and the studio's Examples dialog both use it.
 */
import type { AppModeId } from '@incantly/modes';
import { TOPICS, topicOf } from './examples';
import type { Example, TopicId } from './examples';
import { pageThumbs } from './thumbs';
import type { Thumb, ThumbQueue } from './thumbs';

/** A section shows this many cards until Show all (R2.4). */
export const SECTION_CARDS = 8;

const MODE_NAMES: Record<string, string> = {
  classic: 'Classic',
  graphing: 'Graphing',
  geometry: 'Geometry',
  graphing3d: '3D',
  probability: 'Probability',
  cas: 'CAS',
  scientific: 'Scientific',
  notes: 'Board',
};

export interface GalleryOptions {
  readonly examples: readonly Example[];
  readonly onPick: (e: Example) => void;
  /** Where pictures come from; the page's shared queue by default. */
  readonly thumbs?: ThumbQueue;
  /** A heading above the search box. */
  readonly heading?: string;
  /** One row of cards: no search, no topics, no sections (the landing's recent examples). */
  readonly plain?: boolean;
  /** The topic shown first (the examples page's `?topic=`). */
  readonly topic?: TopicId;
}

export interface Gallery {
  readonly element: HTMLElement;
  focusSearch(): void;
  setExamples(list: readonly Example[]): void;
  /** Sets the search text, as typing it would. */
  search(text: string): void;
  destroy(): void;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...kids);
  return node;
};

const topicInfo = (id: TopicId): (typeof TOPICS)[number] => TOPICS.find((t) => t.id === id) ?? (TOPICS[TOPICS.length - 1] as (typeof TOPICS)[number]);

/** Every word of the search must be found in the example's title, topic, apps or lines (R2.3). */
export function matches(e: Example, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w !== '');
  if (words.length === 0) return true;
  const hay = [e.title, topicInfo(topicOf(e)).title, ...e.modes.map((m) => MODE_NAMES[m] ?? m), e.id, ...e.lines].join('\n').toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** Short words for a card: the title before its first colon is the topic, which the section already says. */
const cardTitle = (e: Example): string => {
  const cut = e.title.indexOf(': ');
  return cut > 0 && cut < 24 ? e.title.slice(cut + 2) : e.title;
};

export function createGallery(options: GalleryOptions): Gallery {
  const thumbs = options.thumbs ?? pageThumbs;
  let examples = options.examples;
  let query = '';
  let topic: TopicId | 'all' = options.topic ?? 'all';
  const opened = new Set<TopicId>();
  const onScreen = new Set<Element>();
  const watch =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entries) => {
            for (const en of entries) {
              if (en.isIntersecting) {
                onScreen.add(en.target);
                ask(en.target as HTMLElement);
              } else onScreen.delete(en.target);
            }
          },
          { rootMargin: '200px' },
        )
      : undefined;

  const input = h('input', { type: 'search', class: 'ex-search', placeholder: 'Search examples', 'aria-label': 'Search examples' });
  const chips = h('div', { class: 'ex-topics', role: 'toolbar', 'aria-label': 'Topics' });
  const body = h('div', { class: 'ex-body' });
  const live = h('p', { class: 'ex-count', 'aria-live': 'polite' });
  const element = options.plain === true
    ? h('section', { class: 'ex-gallery plain', 'aria-label': 'Examples' }, body)
    : h(
        'section',
        { class: 'ex-gallery', 'aria-label': 'Examples' },
        h('div', { class: 'ex-head' }, ...(options.heading ? [h('h2', {}, options.heading)] : []), input, live),
        chips,
        body,
      );

  const show = (pic: HTMLElement, t: Thumb, e: Example): void => {
    pic.replaceChildren();
    pic.dataset['state'] = t.kind;
    if (t.kind === 'image') pic.append(h('img', { src: t.url, alt: '', loading: 'lazy', width: '320', height: '200' }));
    else pic.append(h('pre', { 'aria-hidden': 'true' }, t.lines.join('\n') || e.title));
  };
  const byCard = new WeakMap<Element, Example>();
  const ask = (pic: HTMLElement): void => {
    const e = byCard.get(pic);
    if (!e || pic.dataset['state'] !== 'waiting') return;
    pic.dataset['state'] = 'asked';
    thumbs.request(
      e,
      () => onScreen.has(pic) && pic.isConnected,
      (t) => show(pic, t, e),
    );
  };

  const card = (e: Example): HTMLElement => {
    const info = topicInfo(topicOf(e));
    const pic = h('div', { class: 'ex-pic' });
    pic.style.setProperty('--topic', info.color);
    byCard.set(pic, e);
    const hit = thumbs.cached(e.id);
    if (hit) show(pic, hit, e);
    else {
      pic.dataset['state'] = 'waiting';
      if (watch) watch.observe(pic);
    }
    const badges = h('span', { class: 'ex-modes' }, ...e.modes.map((m: AppModeId) => h('span', { class: 'ex-mode', 'data-mode': m }, MODE_NAMES[m] ?? m)));
    const button = h('button', { type: 'button', class: 'ex-card', 'data-example': e.id, title: e.title }, pic, h('span', { class: 'ex-title' }, cardTitle(e)), badges);
    button.style.setProperty('--topic', info.color);
    button.addEventListener('click', () => options.onPick(e));
    return button;
  };

  const render = (): void => {
    watch?.disconnect();
    onScreen.clear();
    const found = examples.filter((e) => matches(e, query));
    const groups = new Map<TopicId, Example[]>();
    for (const e of found) {
      const id = topicOf(e);
      const list = groups.get(id);
      if (list) list.push(e);
      else groups.set(id, [e]);
    }
    chips.replaceChildren();
    const chip = (id: TopicId | 'all', label: string, count: number, color?: string): void => {
      const b = h('button', { type: 'button', class: 'ex-chip', 'data-topic': id, 'aria-pressed': String(topic === id) }, label, h('span', { class: 'ex-chip-n' }, String(count)));
      if (color) b.style.setProperty('--topic', color);
      b.addEventListener('click', () => {
        topic = id;
        render();
      });
      chips.append(b);
    };
    chip('all', 'All', found.length);
    for (const t of TOPICS) {
      const n = groups.get(t.id)?.length ?? 0;
      if (n > 0) chip(t.id, t.title, n, t.color);
    }
    body.replaceChildren();
    if (options.plain === true) body.append(h('div', { class: 'ex-grid' }, ...found.map(card)));
    else for (const t of TOPICS) {
      const list = groups.get(t.id);
      if (!list || (topic !== 'all' && topic !== t.id)) continue;
      const all = query !== '' || topic === t.id || opened.has(t.id);
      const shown = all ? list : list.slice(0, SECTION_CARDS);
      const grid = h('div', { class: 'ex-grid' }, ...shown.map(card));
      const title = h('h3', {}, h('span', { class: 'ex-dot', 'aria-hidden': 'true' }), t.title, h('span', { class: 'ex-n' }, String(list.length)));
      const section = h('div', { class: 'ex-section', 'data-topic': t.id }, title, grid);
      section.style.setProperty('--topic', t.color);
      if (shown.length < list.length) {
        const more = h('button', { type: 'button', class: 'ex-more' }, `Show all ${list.length}`);
        more.addEventListener('click', () => {
          opened.add(t.id);
          render();
        });
        section.append(more);
      }
      body.append(section);
    }
    if (found.length === 0) body.append(h('p', { class: 'ex-empty' }, `No example matches “${query}”.`));
    live.textContent = query === '' ? `${examples.length} examples` : `${found.length} of ${examples.length} examples`;
    // with no observer (a test, an old browser) every card asks at once; the queue still draws one at a time
    if (!watch) for (const pic of body.querySelectorAll<HTMLElement>('.ex-pic[data-state="waiting"]')) {
      onScreen.add(pic);
      ask(pic);
    }
  };

  input.addEventListener('input', () => {
    query = input.value.trim();
    render();
  });
  render();
  return {
    element,
    focusSearch: () => input.focus(),
    setExamples(list) {
      examples = list;
      opened.clear();
      topic = 'all';
      render();
    },
    search(text) {
      input.value = text;
      query = text.trim();
      render();
    },
    destroy() {
      watch?.disconnect();
      element.remove();
    },
  };
}
