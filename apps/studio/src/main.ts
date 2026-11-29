/** Incantly Studio. Each feature area adds its screens here once it passes all checks. */
import { initPhysicsKernels } from '@incantly/kernel';
import { mountLanding } from './landing';
import { mountStudio } from './studio-page';
import { EXAMPLES } from './examples';
import type { AppModeId } from '@incantly/modes';

// the physics kernels (WebAssembly) compile without blocking; nothing waits for them (physics design 11.6)
void initPhysicsKernels();
const root = document.getElementById('app');
const q = new URLSearchParams(location.search);
// `?mode=geometry` opens an app; `?start` shows the app tiles first (app-modes ui 1)
// `?example=` alone opens in that example's first app
const mode = (q.get('mode') ?? EXAMPLES.find((e) => e.id === q.get('example'))?.modes[0] ?? null) as AppModeId | null;
// a shared figure, a chosen app, or the mode tiles skip the landing page
const direct = mode !== null || q.has('start') || q.has('example') || location.hash.includes('f=');
if (root) {
  const enter = (chosen?: AppModeId, example?: string): void => {
    const picked = chosen ?? mode ?? undefined;
    const studio = mountStudio(root, { ...(picked ? { mode: picked } : {}), start: chosen === undefined && q.has('start'), boardDemo: q.get('board') === 'custom' });
    // a card of the landing's gallery, or `?example=` (.kiro/specs/example-gallery R3.1, R3.3)
    const ex = example ?? q.get('example');
    if (ex) studio.loadExample(ex);
    // the address names what is open, so a reload or a shared link opens it again
    if (example && picked) history.replaceState(null, '', `?mode=${encodeURIComponent(picked)}&example=${encodeURIComponent(example)}`);
    // a shared link (`#f=…`) opens its figure (embed-files-export ui.md 5)
    void studio.files.openLink(location.href);
  };
  if (direct) enter();
  else mountLanding(root, { onStart: enter });
}
