/** Pooled spherical targets: spawning, motion, damage and ray tests. */
import { V3, rand, norm, sub, dot } from '../core/math';
import { raySphere } from '../physics/collision';

export interface Target {
  active: boolean; pos: V3; radius: number; hp: number; maxHp: number;
  vel: V3; min: V3; max: V3; spawnedAt: number; cell: number; turnIn: number; flash: number; stand: boolean;
}
export interface SpawnSpec { pos: V3; radius: number; hp?: number; speed?: number; min?: V3; max?: V3; cell?: number; stand?: boolean }

export class TargetManager {
  readonly pool: Target[] = Array.from({ length: 24 }, () => ({
    active: false, pos: [0, 0, 0] as V3, radius: 0.3, hp: 1, maxHp: 1, vel: [0, 0, 0] as V3, min: [0, 0, 0] as V3, max: [0, 0, 0] as V3,
    spawnedAt: 0, cell: -1, turnIn: 0, flash: 0, stand: false,
  }));
  get active() { return this.pool.filter(t => t.active); }

  spawn(spec: SpawnSpec, now: number): Target | null {
    const t = this.pool.find(q => !q.active);
    if (!t) return null;
    const speed = spec.speed ?? 0;
    const a = rand(0, Math.PI * 2);
    Object.assign(t, {
      active: true, pos: [...spec.pos] as V3, radius: spec.radius, hp: spec.hp ?? 1, maxHp: spec.hp ?? 1,
      vel: [Math.cos(a) * speed, Math.sin(a) * speed * 0.45, 0] as V3,
      min: spec.min ?? spec.pos, max: spec.max ?? spec.pos, spawnedAt: now, cell: spec.cell ?? -1,
      turnIn: rand(0.6, 1.6), flash: 0, stand: !!spec.stand,
    });
    return t;
  }
  clear() { this.pool.forEach(t => (t.active = false)); }

  update(dt: number) {
    for (const t of this.pool) {
      if (!t.active) continue;
      t.flash = Math.max(0, t.flash - dt * 8);
      const speed = Math.hypot(t.vel[0], t.vel[1], t.vel[2]);
      if (!speed) continue;
      t.turnIn -= dt;
      if (t.turnIn <= 0) { // unpredictable strafes at constant speed
        const d = norm([rand(-1, 1), rand(-0.4, 0.4), (t.max[2] - t.min[2]) > 0.1 ? rand(-1, 1) : 0]);
        t.vel = [d[0] * speed, d[1] * speed, d[2] * speed];
        t.turnIn = rand(0.5, 1.5);
      }
      for (let i = 0; i < 3; i++) {
        t.pos[i] += t.vel[i] * dt;
        if (t.pos[i] < t.min[i]) { t.pos[i] = t.min[i]; t.vel[i] = Math.abs(t.vel[i]); }
        if (t.pos[i] > t.max[i]) { t.pos[i] = t.max[i]; t.vel[i] = -Math.abs(t.vel[i]); }
      }
    }
  }

  raycast(o: V3, d: V3): { target: Target; dist: number } | null {
    let best: { target: Target; dist: number } | null = null;
    for (const t of this.pool) {
      if (!t.active) continue;
      const dist = raySphere(o, d, t.pos, t.radius);
      if (dist !== null && (!best || dist < best.dist)) best = { target: t, dist };
    }
    return best;
  }
  /** Angle in radians between the view ray and the nearest target centre. */
  nearestAngle(o: V3, d: V3) {
    let best = Infinity;
    for (const t of this.pool) if (t.active) best = Math.min(best, Math.acos(Math.min(1, dot(d, norm(sub(t.pos, o))))));
    return best;
  }
}
