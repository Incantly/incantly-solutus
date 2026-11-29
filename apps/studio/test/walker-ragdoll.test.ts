/** A walking person and rag dolls (.kiro/specs/mode-examples R6). */
import { afterEach, describe, expect, it } from 'vitest';
import { physics } from '@incantly/kernel';
import { EXAMPLES } from '../src/examples';
import { mountStudio } from '../src/studio-page';
import type { Mounted } from '../src/studio-page';

let root: HTMLElement | null = null;
let m: Mounted | null = null;

const mount = (mode: 'geometry' | 'graphing3d'): Mounted => {
  root = document.createElement('div');
  document.body.append(root);
  m = mountStudio(root, { raf: () => 1, caf: () => undefined, storage: null, mode });
  return m;
};
afterEach(() => {
  m?.dispose();
  root?.remove();
  m = null;
  root = null;
});

/** Plays the film in frames of 1/60 s up to t. */
const play = (s: Mounted, t: number): void => {
  for (let k = 1; k <= Math.round(t * 60); k++) s.session.setTime(k / 60);
};
const pos = (s: Mounted, name: string): { x: number; y: number; z?: number } => {
  const v = s.session.figure.value(name);
  if (physics.isBodyValue(v) || physics.isBody3Value(v)) return v;
  throw new Error(`${name} is not a body`);
};
const height = (p: { y: number; z?: number }): number => p.z ?? p.y;

describe('a walking person and rag dolls (R6)', () => {
  it('each example opens with every line in each of its modes (R6.5)', () => {
    for (const id of ['physics-walker', 'physics-ragdoll', 'space-walker', 'physics-ragdoll-3d']) {
      const e = EXAMPLES.find((x) => x.id === id);
      expect(e, id).toBeDefined();
      for (const mode of e?.modes ?? []) {
        const s = mount(mode as 'geometry' | 'graphing3d');
        s.loadExample(id);
        expect(root?.querySelector('.status')?.textContent, `${id} in ${mode}`).toContain(`${e?.lines.length} of ${e?.lines.length} lines`);
        s.dispose();
        root?.remove();
        m = null;
      }
    }
  });

  it('the walker in the plane kicks every ball forward (R6.1)', () => {
    const s = mount('geometry');
    s.loadExample('physics-walker');
    const v0 = s.session.figure.value('balls') as physics.BodyValue[];
    const x0 = v0.map((b) => b.x);
    play(s, 10);
    const v1 = s.session.figure.value('balls') as physics.BodyValue[];
    v1.forEach((b, i) => expect(b.x, `ball ${i + 1}`).toBeGreaterThan((x0[i] as number) + 1));
  });

  it('the walker in space moves forward and swings its legs (R6.3)', () => {
    const s = mount('graphing3d');
    s.loadExample('space-walker');
    expect(s.session.hasClock()).toBe(true);
    const at = (n: string): { x: number; z: number } => s.session.figure.value(n) as { x: number; z: number };
    const h0 = at('H').x;
    const f0 = at('F1').x - at('F2').x;
    s.session.setTime(0.3);
    expect(at('H').x).toBeGreaterThan(h0);
    expect(at('F1').x - at('F2').x).not.toBeCloseTo(f0, 2);
  });

  it('a number right before t still counts as reading the clock (`5 t` prints as `5t`), and a name ending in t does not', () => {
    const s = mount('geometry');
    s.session.submit('pt = 2');
    s.session.submit('q = 3pt');
    expect(s.session.hasClock()).toBe(false);
    s.session.submit('w = 5 t');
    expect(s.session.hasClock()).toBe(true);
  });

  it('both rag dolls fall down the stairs (R6.2, R6.4)', () => {
    for (const [mode, id] of [['geometry', 'physics-ragdoll'], ['graphing3d', 'physics-ragdoll-3d']] as const) {
      const s = mount(mode);
      s.loadExample(id);
      const t0 = height(pos(s, 'torso'));
      play(s, 4);
      expect(height(pos(s, 'torso')), id).toBeLessThan(t0 - 2.5);
      s.dispose();
      root?.remove();
      m = null;
    }
  });
});
