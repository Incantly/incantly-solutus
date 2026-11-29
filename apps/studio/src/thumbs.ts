/**
 * The gallery's pictures (.kiro/specs/example-gallery R2.5, design "Pictures"): each is drawn from a headless app only
 * when its card is on screen, one at a time between frames, and kept for the page.
 */
import { createHeadlessApp, exportFigure } from '@incantly/sdk';
import type { Example } from './examples';

export const THUMB_SIZE = { width: 320, height: 200 } as const;

/** What a card shows: a picture, or the first lines of the example when it has no picture. */
export type Thumb = { readonly kind: 'image'; readonly url: string } | { readonly kind: 'lines'; readonly lines: readonly string[] };

/** Figures whose world is stepped are drawn at their start, so drawing one steps nothing. */
const STEPPED = /\b(Body|Bodies|Ground|Liquid|Pour|Water|Waves|Cloth|Smoke|Fire|Vehicle)\(/;
/** Apps with no graph to draw. */
const NO_PICTURE = new Set(['scientific', 'cas']);

const linesThumb = (e: Example): Thumb => ({ kind: 'lines', lines: e.lines.filter((l) => !l.startsWith('@')).slice(0, 3) });

/** Draws one example's picture. Never throws: a failure gives the lines picture. */
export async function drawThumb(e: Example, pixelRatio = 1): Promise<Thumb> {
  const mode = e.modes[0];
  if (mode === undefined || NO_PICTURE.has(mode)) return linesThumb(e);
  const script = e.lines.join('\n');
  try {
    const app = createHeadlessApp({ mode, script, size: THUMB_SIZE });
    try {
      if (!STEPPED.test(script)) {
        app.clock.pause();
        const range = app.figure.clockRange();
        const t = Math.min(1.2, Number.isFinite(range.to) ? range.to : 1.2);
        if (t > range.from) app.clock.seek(t);
      }
      const r = await exportFigure(app, { format: 'png', scale: Math.min(2, Math.max(1, pixelRatio)), width: THUMB_SIZE.width, height: THUMB_SIZE.height });
      if (!('ok' in r) || r.ok !== true || !('blob' in r)) return linesThumb(e);
      return { kind: 'image', url: URL.createObjectURL(r.blob) };
    } finally {
      app.destroy();
    }
  } catch {
    return linesThumb(e);
  }
}

interface Job {
  readonly example: Example;
  readonly wanted: () => boolean;
  readonly done: (t: Thumb) => void;
}

type Idle = (run: () => void) => void;

const defaultIdle: Idle = (run) => {
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(run, { timeout: 300 });
  else setTimeout(run, 16);
};

/** Draws pictures one at a time, in the order asked, skipping cards no longer on screen. */
export class ThumbQueue {
  private readonly cache = new Map<string, Thumb>();
  private readonly jobs: Job[] = [];
  private draining = false;

  constructor(
    private readonly draw: (e: Example) => Promise<Thumb> = (e) => drawThumb(e, (globalThis as { devicePixelRatio?: number }).devicePixelRatio ?? 1),
    private readonly idle: Idle = defaultIdle,
  ) {}

  /** The picture made earlier this page, if any. */
  cached(id: string): Thumb | undefined {
    return this.cache.get(id);
  }

  /** Asks for a picture. `wanted` is asked again just before drawing; `done` gets the picture. */
  request(example: Example, wanted: () => boolean, done: (t: Thumb) => void): void {
    const hit = this.cache.get(example.id);
    if (hit) {
      done(hit);
      return;
    }
    this.jobs.push({ example, wanted, done });
    if (!this.draining) {
      this.draining = true;
      this.idle(() => void this.next());
    }
  }

  /** How many cards wait for a picture. */
  waiting(): number {
    return this.jobs.length;
  }

  private async next(): Promise<void> {
    const job = this.jobs.shift();
    if (!job) {
      this.draining = false;
      return;
    }
    const hit = this.cache.get(job.example.id);
    if (hit) job.done(hit);
    else if (job.wanted()) {
      const t = await this.draw(job.example);
      this.cache.set(job.example.id, t);
      job.done(t);
    }
    this.idle(() => void this.next());
  }
}

/** One queue for the page: the landing and the studio share its pictures. */
export const pageThumbs = new ThumbQueue();
