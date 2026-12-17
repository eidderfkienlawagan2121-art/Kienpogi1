import { M4, V3, add, cross, norm, sub, identity } from './math';

/** Procedural surface patterns evaluated in the fragment shader. */
export const Pattern = { none: 0, floor: 1, wall: 2, camo: 3, fabric: 4, brushed: 5, wood: 6, carbon: 7 } as const;
export interface Material { color: V3; rough?: number; metal?: number; emissive?: number; pattern?: number }
export const hex = (h: number): V3 => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
export const mat = (color: number, rough = 0.7, metal = 0, emissive = 0, pattern = 0): Material =>
  ({ color: hex(color), rough, metal, emissive, pattern });

/** Interleaved: position(3) normal(3) color(3) rough, metal, emissive, pattern (4) */
export const STRIDE = 13;

export class Geo {
  data: number[] = [];
  get count() { return this.data.length / STRIDE; }

  vertex(p: V3, n: V3, m: Material, t: M4) {
    const x = t[0] * p[0] + t[4] * p[1] + t[8] * p[2] + t[12];
    const y = t[1] * p[0] + t[5] * p[1] + t[9] * p[2] + t[13];
    const z = t[2] * p[0] + t[6] * p[1] + t[10] * p[2] + t[14];
    const nn = norm([
      t[0] * n[0] + t[4] * n[1] + t[8] * n[2],
      t[1] * n[0] + t[5] * n[1] + t[9] * n[2],
      t[2] * n[0] + t[6] * n[1] + t[10] * n[2],
    ]);
    this.data.push(x, y, z, nn[0], nn[1], nn[2], m.color[0], m.color[1], m.color[2],
      m.rough ?? 0.7, m.metal ?? 0, m.emissive ?? 0, m.pattern ?? 0);
  }
  tri(a: V3, b: V3, c: V3, m: Material, t: M4, na?: V3, nb?: V3, nc?: V3) {
    const f = na ? na : norm(cross(sub(b, a), sub(c, a)));
    this.vertex(a, na ?? f, m, t); this.vertex(b, nb ?? f, m, t); this.vertex(c, nc ?? f, m, t);
  }
  quad(a: V3, b: V3, c: V3, d: V3, m: Material, t: M4 = identity()) {
    this.tri(a, b, c, m, t); this.tri(a, c, d, m, t);
  }

  /** Box with chamfered edges, so highlights catch the silhouette like a machined part. */
  box(center: V3, size: V3, m: Material, bevel = 0, t: M4 = identity()) {
    const h: V3 = [size[0] / 2, size[1] / 2, size[2] / 2];
    const b = Math.min(bevel, h[0] * 0.9, h[1] * 0.9, h[2] * 0.9);
    // vertex on face `axis` with signs s
    const pt = (s: V3, axis: number): V3 => add(center, [0, 1, 2].map(i => s[i] * (h[i] - (i === axis ? 0 : b))) as V3);
    const face = (pts: V3[], outward: V3) => {
      const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
      if (n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2] < 0) pts.reverse();
      for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], m, t);
    };
    for (let axis = 0; axis < 3; axis++) for (const dir of [-1, 1]) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3;
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, sv]) => {
        const s: V3 = [0, 0, 0]; s[axis] = dir; s[u] = su; s[v] = sv; return pt(s, axis);
      });
      const out: V3 = [0, 0, 0]; out[axis] = dir; face(pts, out);
    }
    if (b <= 0) return this;
    for (let axis = 0; axis < 3; axis++) { // 12 edge strips
      const u = (axis + 1) % 3, v = (axis + 2) % 3;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const s0: V3 = [0, 0, 0]; s0[u] = su; s0[v] = sv; s0[axis] = -1;
        const s1: V3 = [...s0]; s1[axis] = 1;
        const out: V3 = [0, 0, 0]; out[u] = su; out[v] = sv;
        face([pt(s0, u), pt(s1, u), pt(s1, v), pt(s0, v)], out);
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      const s: V3 = [sx, sy, sz]; face([pt(s, 0), pt(s, 1), pt(s, 2)], s);
    }
    return this;
  }

  /** Tapered capsule-like tube from a to b with smooth normals and optional rounded ends. */
  tube(a: V3, b: V3, r0: number, r1: number, m: Material, seg = 12, round = true, t: M4 = identity()) {
    const d = norm(sub(b, a));
    const up: V3 = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const x = norm(cross(up, d)), y = cross(d, x);
    const rings: { c: V3; r: number; k: number }[] = [];
    const cap = (c: V3, r: number, sign: number) => {
      const out: { c: V3; r: number; k: number }[] = [];
      for (let i = 1; i <= 3; i++) {
        const a2 = (i / 3) * Math.PI / 2;
        out.push({ c: add(c, [d[0] * sign * r * Math.sin(a2), d[1] * sign * r * Math.sin(a2), d[2] * sign * r * Math.sin(a2)]), r: r * Math.cos(a2), k: sign * a2 });
      }
      return out;
    };
    if (round) rings.push(...cap(a, r0, -1).reverse());
    rings.push({ c: a, r: r0, k: 0 }, { c: b, r: r1, k: 0 });
    if (round) rings.push(...cap(b, r1, 1));
    const radial = (ang: number): V3 => [0, 1, 2].map(i => x[i] * Math.cos(ang) + y[i] * Math.sin(ang)) as V3;
    const P = (ring: { c: V3; r: number }, ang: number): V3 => { const q = radial(ang); return add(ring.c, [q[0] * ring.r, q[1] * ring.r, q[2] * ring.r]); };
    const N = (ring: { k: number }, ang: number): V3 => {
      const q = radial(ang), c = Math.cos(ring.k), s = Math.sin(ring.k);
      return [q[0] * c + d[0] * s, q[1] * c + d[1] * s, q[2] * c + d[2] * s];
    };
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, A = rings[j], B = rings[j + 1];
      this.tri(P(A, a0), P(A, a1), P(B, a1), m, t, N(A, a0), N(A, a1), N(B, a1));
      this.tri(P(A, a0), P(B, a1), P(B, a0), m, t, N(A, a0), N(B, a1), N(B, a0));
    }
    if (!round) for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri(a, P(rings[0], a1), P(rings[0], a0), m, t);
      this.tri(b, P(rings[1], a0), P(rings[1], a1), m, t);
    }
    return this;
  }

  /** Open ring (torus) in the XY plane, used for sights and target stands. */
  ring(c: V3, radius: number, thick: number, m: Material, seg = 24, t: M4 = identity()) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tube(add(c, [Math.cos(a0) * radius, Math.sin(a0) * radius, 0]), add(c, [Math.cos(a1) * radius, Math.sin(a1) * radius, 0]), thick, thick, m, 6, false, t);
    }
    return this;
  }

  sphere(c: V3, r: number, m: Material, seg = 24, t: M4 = identity()) {
    const rows = Math.max(6, seg >> 1);
    const n = (i: number, j: number): V3 => {
      const th = (i / rows) * Math.PI, ph = (j / seg) * Math.PI * 2;
      return [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
    };
    const p = (q: V3): V3 => [c[0] + q[0] * r, c[1] + q[1] * r, c[2] + q[2] * r];
    for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) {
      const a = n(i, j), b = n(i + 1, j), cc = n(i + 1, j + 1), d = n(i, j + 1);
      this.tri(p(a), p(cc), p(b), m, t, a, cc, b);
      this.tri(p(a), p(d), p(cc), m, t, a, d, cc);
    }
    return this;
  }

  disc(r: number, m: Material, seg = 12) {
    for (let i = 0; i < seg; i++) {
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
      this.tri([0, 0, 0], [Math.cos(a0) * r, Math.sin(a0) * r, 0], [Math.cos(a1) * r, Math.sin(a1) * r, 0], m, identity());
    }
    return this;
  }
}
