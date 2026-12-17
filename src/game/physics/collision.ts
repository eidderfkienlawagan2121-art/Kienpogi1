import { V3 } from '../core/math';

export interface AABB { min: V3; max: V3 }
export const aabb = (center: V3, size: V3): AABB => ({
  min: [center[0] - size[0] / 2, center[1] - size[1] / 2, center[2] - size[2] / 2],
  max: [center[0] + size[0] / 2, center[1] + size[1] / 2, center[2] + size[2] / 2],
});

const EPS = 1e-4;
export const PLAYER_HALF = 0.35;

function overlaps(pos: V3, height: number, b: AABB) {
  return pos[0] + PLAYER_HALF > b.min[0] + EPS && pos[0] - PLAYER_HALF < b.max[0] - EPS
    && pos[1] + height > b.min[1] + EPS && pos[1] < b.max[1] - EPS
    && pos[2] + PLAYER_HALF > b.min[2] + EPS && pos[2] - PLAYER_HALF < b.max[2] - EPS;
}
export const isBlocked = (pos: V3, height: number, boxes: AABB[]) => boxes.some(b => overlaps(pos, height, b));

/** Sweep the player box one axis at a time. Sub-steps prevent tunnelling through thin geometry. */
export function moveAndCollide(pos: V3, vel: V3, height: number, boxes: AABB[], dt: number): boolean {
  let grounded = false;
  const travel = Math.max(Math.abs(vel[0]), Math.abs(vel[1]), Math.abs(vel[2])) * dt;
  const steps = Math.max(1, Math.ceil(travel / 0.2));
  const h = dt / steps;
  for (let s = 0; s < steps; s++) {
    for (const axis of [0, 2, 1]) {
      const delta = vel[axis] * h;
      if (!delta) continue;
      pos[axis] += delta;
      for (const b of boxes) {
        if (!overlaps(pos, height, b)) continue;
        if (axis === 1) {
          if (delta < 0) { pos[1] = b.max[1]; grounded = true; } else pos[1] = b.min[1] - height;
        } else {
          pos[axis] = delta > 0 ? b.min[axis] - PLAYER_HALF : b.max[axis] + PLAYER_HALF;
        }
        vel[axis] = 0;
      }
    }
  }
  return grounded;
}

export interface RayHit { dist: number; normal: V3 }
export function rayAABB(o: V3, d: V3, b: AABB): RayHit | null {
  let tmin = -Infinity, tmax = Infinity, axis = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (o[i] < b.min[i] || o[i] > b.max[i]) return null; continue; }
    let t0 = (b.min[i] - o[i]) / d[i], t1 = (b.max[i] - o[i]) / d[i];
    if (t0 > t1) [t0, t1] = [t1, t0];
    if (t0 > tmin) { tmin = t0; axis = i; }
    tmax = Math.min(tmax, t1);
  }
  if (tmax < tmin || tmin < 0) return null;
  const normal: V3 = [0, 0, 0];
  normal[axis] = d[axis] > 0 ? -1 : 1;
  return { dist: tmin, normal };
}
export function raycastWorld(o: V3, d: V3, boxes: AABB[]): RayHit | null {
  let best: RayHit | null = null;
  for (const b of boxes) { const h = rayAABB(o, d, b); if (h && (!best || h.dist < best.dist)) best = h; }
  return best;
}
export function raySphere(o: V3, d: V3, c: V3, r: number): number | null {
  const x = o[0] - c[0], y = o[1] - c[1], z = o[2] - c[2];
  const b = x * d[0] + y * d[1] + z * d[2], disc = b * b - (x * x + y * y + z * z - r * r);
  if (disc < 0) return null;
  const t = -b - Math.sqrt(disc);
  return t >= 0 ? t : null;
}
