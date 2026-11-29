/**
 * Turning the camera while a world runs in the physics worker (docs/features/physics/design.md 9.6): the camera line is
 * the only change, so the worker's world goes on. It is not loaded again, so the film neither freezes nor plays from its
 * start (drops that had left the view came back, smoke replayed).
 */
import { describe, expect, it } from 'vitest';
import { Figure, physics3Of } from '@incantly/kernel';
import { sdkRegistry } from '../../src/registry';
import { PhysicsWorkerHost, PhysicsWorkerState, cameraOnly } from '../../src/worker/index';
import type { FromWorker, PhysicsChannel, ToWorker } from '../../src/worker/index';

const make = (lines: readonly string[]): Figure => {
  const f = new Figure({ commands: sdkRegistry() });
  for (const l of lines) {
    const r = f.apply(l);
    if (!r.ok) throw new Error(`${l}: ${(r as { message: string }).message}`);
  }
  return f;
};

function sameThread(posts: ToWorker[]): PhysicsChannel {
  const state = new PhysicsWorkerState();
  let cb: ((m: FromWorker) => void) | undefined;
  return {
    post: (m) => {
      posts.push(m);
      const { reply, transfer } = state.handle(structuredClone(m));
      cb?.(structuredClone(reply, { transfer }));
    },
    onMessage: (f) => {
      cb = f;
    },
    onError: () => {},
    close: () => {
      cb = undefined;
    },
  };
}

const WATER = [
  'g = Ground()',
  'net = Cloth((-1.2, -1.2, 1.5), (2.4, 0, 0), (0, 2.4, 0), 24, 24, mass = 0.3, stretch = 0.9, pins = "corners")',
  'tap = Pour((0, 0, 3), 120, 1, max = 600)',
  'space with target = (0, 0, 1), azimuth = -35deg, elevation = 25deg',
];
const FIRE = [
  'g = Ground()',
  'blaze = Fire((0, 0, 0))',
  'flag = Cloth((-0.8, -0.8, 1.2), (1.6, 0, 0), (0, 1.6, 0), 32, 32, mass = 0.1, pins = "corners")',
  'space with target = (0, 0, 1.2), azimuth = -35deg, elevation = 22deg, zoom = 1.6',
];
const CAMERA = ['space with azimuth = -20deg', 'ViewPreset(top)', 'space with zoom = 2.5', 'ViewReset()'];

/** Plays `lines` to 4 s in the worker, then writes a camera line each second; the film matches the page with no worker. */
function turnWhilePlaying(lines: readonly string[]): ToWorker[] {
  const posts: ToWorker[] = [];
  const page = make(lines);
  const alone = make(lines);
  const host = new PhysicsWorkerHost(page, () => sameThread(posts));
  for (let k = 1; k <= 8 * 60; k++) {
    const t = k / 60;
    if (k >= 4 * 60 && k % 60 === 0) {
      const line = CAMERA[(k / 60 - 4) % CAMERA.length] as string;
      expect(page.apply(line).ok, line).toBe(true);
      alone.apply(line);
    }
    page.setClock(t);
    host.frame(t);
    alone.setClock(t);
    // the worker answers the time it was asked, never a time it is still catching up to
    expect(host.lastT).toBeCloseTo(t, 9);
    if (k % 30 === 0) expect(physics3Of(page).remoteInfo.hash, `t = ${t}`).toBe(physics3Of(alone).worldHash());
  }
  return posts;
}

describe('a camera line while the world runs in the worker', () => {
  it('cloth catching water: the world is loaded once, each turn sends only the camera line, the film is the same', { timeout: 30_000 }, () => {
    const posts = turnWhilePlaying(WATER);
    expect(posts.filter((m) => m.k === 'load')).toHaveLength(1);
    expect(posts.filter((m) => m.k === 'camera')).toHaveLength(5);
  });

  it('a flag over a fire: the smoke grid goes on through the turns', { timeout: 30_000 }, () => {
    const posts = turnWhilePlaying(FIRE);
    expect(posts.filter((m) => m.k === 'load')).toHaveLength(1);
    expect(posts.filter((m) => m.k === 'camera')).toHaveLength(5);
  });

  it('any other line still loads the whole script', () => {
    const posts: ToWorker[] = [];
    const page = make(WATER);
    const host = new PhysicsWorkerHost(page, () => sameThread(posts));
    host.frame(0.5);
    page.apply('ball = Sphere((0, 0, 0.5), 0.3)');
    host.frame(0.6);
    page.apply('space with azimuth = 10deg, clip = true');
    host.frame(0.7);
    expect(posts.map((m) => m.k)).toEqual(['load', 'frame', 'load', 'frame', 'camera', 'frame']);
  });
});

describe('cameraOnly', () => {
  const a = 'g = Ground()\nspace = Space(azimuth = 10deg)\n';
  it('gives the new camera line when it is the only change', () => {
    expect(cameraOnly(a, 'g = Ground()\nspace = Space(azimuth = 20deg)\n')).toBe('space = Space(azimuth = 20deg)');
  });
  it('gives nothing for a first script, the same script, or any other change', () => {
    expect(cameraOnly('', a)).toBeUndefined();
    expect(cameraOnly(a, a)).toBeUndefined();
    expect(cameraOnly(a, 'g = Ground(1)\nspace = Space(azimuth = 20deg)\n')).toBeUndefined();
    expect(cameraOnly(a, 'g = Ground()\n')).toBeUndefined();
    expect(cameraOnly('g = Ground()\n', 'g = Ground()\nspace = Space(azimuth = 20deg)\n')).toBeUndefined();
  });
});
