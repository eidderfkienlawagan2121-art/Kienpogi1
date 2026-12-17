export type V3 = [number, number, number];
export type M4 = Float32Array;
export const DEG = Math.PI / 180;
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const smooth = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Forward vector for yaw (around Y) and pitch (around X). Yaw 0 looks down -Z. */
export const forwardFrom = (yaw: number, pitch: number): V3 =>
  [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

export function identity(): M4 {
  const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m;
}
export function mul(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
export function translation(x: number, y: number, z: number): M4 {
  const m = identity(); m[12] = x; m[13] = y; m[14] = z; return m;
}
export function scaling(x: number, y = x, z = x): M4 {
  const m = identity(); m[0] = x; m[5] = y; m[10] = z; return m;
}
export function rotX(a: number): M4 { const m = identity(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
export function rotY(a: number): M4 { const m = identity(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
export function rotZ(a: number): M4 { const m = identity(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
/** Translate, then rotate Y, X, Z, then uniform scale. */
export function trs(p: V3, rx = 0, ry = 0, rz = 0, s = 1): M4 {
  return mul(translation(p[0], p[1], p[2]), mul(rotY(ry), mul(rotX(rx), mul(rotZ(rz), scaling(s)))));
}
export function perspective(fovY: number, aspect: number, near: number, far: number): M4 {
  const m = new Float32Array(16), f = 1 / Math.tan(fovY / 2);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = (2 * far * near) / (near - far);
  return m;
}
export function ortho(l: number, r: number, b: number, t: number, n: number, f: number): M4 {
  const m = identity();
  m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
  m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n);
  return m;
}
export function lookAt(eye: V3, target: V3, up: V3): M4 {
  const z = norm(sub(eye, target)), x = norm(cross(up, z)), y = cross(z, x);
  const m = identity();
  m[0] = x[0]; m[4] = x[1]; m[8] = x[2]; m[1] = y[0]; m[5] = y[1]; m[9] = y[2]; m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
  m[12] = -dot(x, eye); m[13] = -dot(y, eye); m[14] = -dot(z, eye);
  return m;
}
/** Matrix whose local +Z axis points along n (used for decals). */
export function basisFromNormal(p: V3, n: V3, s: number): M4 {
  const up: V3 = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
  const x = norm(cross(up, n)), y = cross(n, x);
  const m = identity();
  m[0] = x[0] * s; m[1] = x[1] * s; m[2] = x[2] * s; m[4] = y[0] * s; m[5] = y[1] * s; m[6] = y[2] * s;
  m[8] = n[0] * s; m[9] = n[1] * s; m[10] = n[2] * s; m[12] = p[0]; m[13] = p[1]; m[14] = p[2];
  return m;
}
