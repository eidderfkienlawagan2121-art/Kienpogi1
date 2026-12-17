/** Pooled, instanced decals, sparks, shards, casings and tracers. Fixed budgets, no allocation per shot. */
import { Geo, mat } from '../core/geometry';
import type { Renderer, DrawItem, Mesh } from '../core/Renderer';
import { V3, M4, basisFromNormal, rand, trs, norm, sub, len } from '../core/math';

interface Particle { life: number; max: number; p: V3; v: V3; size: number; spin: number; gravity: number }

class Pool {
  items: Particle[];
  data: Float32Array;
  private next = 0;
  constructor(public mesh: Mesh, size: number) {
    this.items = Array.from({ length: size }, () => ({ life: 0, max: 1, p: [0, 0, 0] as V3, v: [0, 0, 0] as V3, size: 1, spin: 0, gravity: 0 }));
    this.data = new Float32Array(size * 16);
  }
  emit(p: V3, v: V3, size: number, life: number, gravity: number) {
    const q = this.items[this.next];
    this.next = (this.next + 1) % this.items.length;
    q.p = [...p]; q.v = v; q.size = size; q.life = q.max = life; q.gravity = gravity; q.spin = rand(0, 6);
  }
  update(dt: number) {
    let n = 0;
    for (const q of this.items) {
      if (q.life <= 0) continue;
      q.life -= dt;
      if (q.life <= 0) continue;
      q.v[1] -= q.gravity * dt;
      for (let i = 0; i < 3; i++) q.p[i] += q.v[i] * dt;
      if (q.p[1] < 0.01 && q.gravity) { q.p[1] = 0.01; q.v = [q.v[0] * 0.5, -q.v[1] * 0.3, q.v[2] * 0.5]; }
      q.spin += dt * 9;
      const s = q.size * Math.min(1, (q.life / q.max) * 3);
      this.data.set(trs(q.p, q.spin, q.spin * 0.7, 0, s), n++ * 16);
    }
    return n;
  }
  clear() { this.items.forEach(q => (q.life = 0)); }
}

export class Effects {
  private sparks: Pool; private shards: Pool; private casings: Pool;
  private decalMesh: Mesh; private decals: Float32Array; private decalCount = 0; private decalNext = 0;
  private tracerMesh: Mesh; private tracers: { m: M4; life: number }[] = [];
  private tracerData = new Float32Array(12 * 16);
  quality = 1;

  constructor(renderer: Renderer) {
    const box = (s: V3, color: number, glow = 0, metal = 0) => renderer.createMesh(new Geo().box([0, 0, 0], s, mat(color, 0.35, metal, glow)));
    this.sparks = new Pool(box([0.022, 0.022, 0.022], 0xffc46a, 3), 160);
    this.shards = new Pool(renderer.createMesh(new Geo().box([0, 0, 0], [0.07, 0.07, 0.018], mat(0x3fe0ff, 0.2, 0.2, 1.4))), 200);
    this.casings = new Pool(renderer.createMesh(new Geo().tube([0, 0, -0.014], [0, 0, 0.014], 0.0055, 0.0055, mat(0xd9ab4a, 0.3, 1), 8, false)), 40);
    const hole = new Geo().disc(0.045, mat(0x08090b, 0.9));
    hole.ring([0, 0, 0], 0.048, 0.006, mat(0x555a62, 0.7), 10);
    this.decalMesh = renderer.createMesh(hole);
    this.decals = new Float32Array(96 * 16);
    this.tracerMesh = renderer.createMesh(new Geo().tube([0, 0, 0], [0, 0, 1], 0.006, 0.006, mat(0xffd58a, 1, 0, 2), 5, false));
  }

  impact(point: V3, normal: V3) {
    const p: V3 = [point[0] + normal[0] * 0.008, point[1] + normal[1] * 0.008, point[2] + normal[2] * 0.008];
    this.decals.set(basisFromNormal(p, normal, rand(0.8, 1.15)), this.decalNext * 16);
    this.decalNext = (this.decalNext + 1) % 96;
    this.decalCount = Math.min(96, this.decalCount + 1);
    for (let i = 0; i < Math.round(9 * this.quality); i++)
      this.sparks.emit(p, [normal[0] * 2 + rand(-1.5, 1.5), normal[1] * 2 + rand(-0.5, 2), normal[2] * 2 + rand(-1.5, 1.5)], rand(0.5, 1.2), rand(0.15, 0.4), 9);
  }
  shatter(center: V3, radius: number) {
    for (let i = 0; i < Math.round(18 * this.quality); i++) {
      const d = norm([rand(-1, 1), rand(-1, 1), rand(-1, 1)]);
      this.shards.emit([center[0] + d[0] * radius * 0.6, center[1] + d[1] * radius * 0.6, center[2] + d[2] * radius * 0.6],
        [d[0] * rand(2, 5), d[1] * rand(2, 5), d[2] * rand(2, 5)], radius * rand(2, 4), rand(0.3, 0.6), 7);
    }
  }
  casing(p: V3, right: V3) {
    this.casings.emit(p, [right[0] * rand(1.2, 2) , rand(1, 1.8), right[2] * rand(1.2, 2)], 1, 0.9, 9.8);
  }
  tracer(from: V3, to: V3) {
    const d = sub(to, from), l = len(d);
    if (l < 2) return;
    const m = basisFromNormal(from, norm(d), 1);
    for (let i = 8; i < 11; i++) m[i] *= l;
    this.tracers.push({ m, life: 0.035 });
    if (this.tracers.length > 12) this.tracers.shift();
  }
  clear() { this.sparks.clear(); this.shards.clear(); this.casings.clear(); this.decalCount = this.decalNext = 0; this.tracers = []; }

  update(dt: number, out: DrawItem[]) {
    if (this.decalCount) out.push({ mesh: this.decalMesh, instances: { data: this.decals, count: this.decalCount } });
    for (const pool of [this.sparks, this.shards, this.casings]) {
      const count = pool.update(dt);
      if (count) out.push({ mesh: pool.mesh, instances: { data: pool.data, count } });
    }
    this.tracers = this.tracers.filter(t => (t.life -= dt) > 0);
    this.tracers.forEach((t, i) => this.tracerData.set(t.m, i * 16));
    if (this.tracers.length) out.push({ mesh: this.tracerMesh, instances: { data: this.tracerData, count: this.tracers.length }, additive: true });
  }
  get activeDecals() { return this.decalCount; }
}
