/**
 * The examples page, `examples.html` (.kiro/specs/studio-landing R4): the landing's top bar and the gallery of every
 * example. A card opens the studio with the example loaded; `?topic=` opens the gallery on one topic.
 */
import { EXAMPLES, TOPICS } from './examples';
import type { Example, TopicId } from './examples';
import { createGallery } from './gallery';
import type { Gallery } from './gallery';

export interface ExamplesPageOptions {
  /** Opens the studio with an example; the browser's address by default. */
  readonly open?: (e: Example) => void;
  /** The address's query, for `?topic=`. */
  readonly search?: string;
}

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...kids);
  return node;
};

/** Where a card goes: the studio in the example's first app, with the example loaded. */
export const studioUrl = (e: Example): string => `./?mode=${encodeURIComponent(e.modes[0] ?? 'classic')}&example=${encodeURIComponent(e.id)}`;

export function mountExamplesPage(root: HTMLElement, options: ExamplesPageOptions = {}): Gallery {
  const open = options.open ?? ((e: Example): void => location.assign(studioUrl(e)));
  const asked = new URLSearchParams(options.search ?? '').get('topic');
  const topic = TOPICS.find((t) => t.id === asked)?.id as TopicId | undefined;
  const gallery = createGallery({ examples: EXAMPLES, heading: 'Examples', onPick: open, ...(topic ? { topic } : {}) });
  const page = h(
    'div',
    { class: 'landing theme-dark examples-page' },
    h(
      'header',
      { class: 'land-bar' },
      h('a', { class: 'brand', href: './' }, h('span', { class: 'logo', 'aria-hidden': 'true' }, '∿'), h('span', { class: 'brand-name' }, 'Incantly')),
      h('nav', { class: 'land-nav' }, h('a', { class: 'land-nav-link', href: './' }, 'Home'), h('a', { class: 'land-pill light small', href: './?mode=classic' }, 'Start')),
    ),
    h(
      'section',
      { class: 'examples-hero' },
      h('h1', {}, 'Examples'),
      h('p', {}, `${EXAMPLES.length} live figures, each a few lines. Open one, then change a line or drag a point.`),
    ),
    h('main', { class: 'examples-main' }, gallery.element),
  );
  root.replaceChildren(page);
  return gallery;
}
