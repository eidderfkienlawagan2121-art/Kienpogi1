/** Each scenario only decides where and how targets appear; scoring lives in Session. */
import { V3, rand } from '../core/math';
import type { TargetManager, SpawnSpec } from '../targets/TargetManager';

export type ModeId = 'gridshot' | 'microshot' | 'tracking' | 'sixshot' | 'flick' | 'movement';
export interface ModeOptions { sizeScale: number; speedScale: number }
export interface Mode {
  id: ModeId; name: string; description: string; count: number; playerStart: V3;
  spawn(tm: TargetManager, opts: ModeOptions, now: number, index: number): SpawnSpec;
}

/** Retry a few times so new targets do not overlap live ones. */
function freeSpot(tm: TargetManager, radius: number, pick: () => V3): V3 {
  let p = pick();
  for (let i = 0; i < 20; i++) {
    if (tm.active.every(t => Math.hypot(t.pos[0] - p[0], t.pos[1] - p[1], t.pos[2] - p[2]) > t.radius + radius + 0.25)) break;
    p = pick();
  }
  return p;
}
const START: V3 = [0, 0, 4];

export const MODES: Record<ModeId, Mode> = {
  gridshot: {
    id: 'gridshot', name: 'Gridshot', description: 'Three targets on a 5×4 grid. Clear them as fast as you can.', count: 3, playerStart: START,
    spawn(tm, o, _now, _i) {
      const used = new Set(tm.active.map(t => t.cell));
      const free = Array.from({ length: 20 }, (_, i) => i).filter(i => !used.has(i));
      const cell = free[Math.floor(Math.random() * free.length)];
      return { pos: [((cell % 5) - 2) * 1.15, 1.0 + Math.floor(cell / 5) * 0.95, -8], radius: 0.33 * o.sizeScale, cell };
    },
  },
  microshot: {
    id: 'microshot', name: 'Microshot', description: 'One tiny target near your last one. Precision micro-flicks.', count: 1, playerStart: START,
    spawn(tm, o) {
      const radius = 0.11 * o.sizeScale;
      return { pos: freeSpot(tm, radius, () => [rand(-2.2, 2.2), rand(0.9, 2.9), -9]), radius };
    },
  },
  tracking: {
    id: 'tracking', name: 'Tracking', description: 'Keep your crosshair on a strafing target while holding fire.', count: 1, playerStart: START,
    spawn(_tm, o) {
      return { pos: [rand(-3, 3), rand(1.3, 2.4), -9], radius: 0.38 * o.sizeScale, hp: 40, speed: 3.2 * o.speedScale, min: [-6, 0.9, -9], max: [6, 3.4, -9] };
    },
  },
  sixshot: {
    id: 'sixshot', name: 'Sixshot', description: 'Six small targets spread wide. Switch quickly and cleanly.', count: 6, playerStart: START,
    spawn(tm, o) {
      const radius = 0.17 * o.sizeScale;
      return { pos: freeSpot(tm, radius, () => [rand(-4, 4), rand(0.7, 3.8), rand(-10.5, -8.5)]), radius };
    },
  },
  flick: {
    id: 'flick', name: 'Flick Training', description: 'Alternating left and right spawns of mixed sizes. Measures acquisition speed.', count: 1, playerStart: START,
    spawn(tm, o, _now, i) {
      const radius = [0.16, 0.24, 0.34][Math.floor(Math.random() * 3)] * o.sizeScale;
      const side = i % 2 ? 1 : -1;
      return { pos: freeSpot(tm, radius, () => [side * rand(2, 8), rand(0.7, 4.2), -9]), radius };
    },
  },
  movement: {
    id: 'movement', name: 'Movement Training', description: 'Run, slide and jump through the hall while clearing static and moving targets all around.', count: 6, playerStart: [0, 0, 6],
    spawn(tm, o, _now, i) {
      const radius = rand(0.22, 0.4) * o.sizeScale;
      const pos = freeSpot(tm, radius, () => [rand(-8, 8), rand(0.9, 3.4), rand(-24, -3)]);
      if (i % 3 !== 2) return { pos, radius, stand: true };
      return { pos, radius, speed: rand(1.5, 3.5) * o.speedScale, min: [pos[0] - 3, 0.8, pos[2]], max: [pos[0] + 3, 3.6, pos[2]] };
    },
  },
};
export const MODE_IDS = Object.keys(MODES) as ModeId[];
