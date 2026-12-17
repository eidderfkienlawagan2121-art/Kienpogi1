import { Geo, mat, Pattern } from '../core/geometry';
import type { V3 } from '../core/math';
import { AABB, aabb } from '../physics/collision';

export const ROOM = { minX: -15, maxX: 15, minZ: -30, maxZ: 12, height: 8 };

export interface Environment { solid: Geo; shell: Geo; colliders: AABB[] }

/** Indoor esports training hall. `shell` never casts shadows; `solid` does. */
export function buildRange(): Environment {
  const solid = new Geo(), shell = new Geo(), colliders: AABB[] = [];
  const floor = mat(0x3a3f47, 0.45, 0.05, 0, Pattern.floor);
  const wall = mat(0x59616d, 0.85, 0, 0, Pattern.wall);
  const dark = mat(0x1b1f26, 0.55, 0.5, 0, Pattern.brushed);
  const steel = mat(0x8a939e, 0.32, 0.9, 0, Pattern.brushed);
  const cyan = mat(0x25d0ff, 0.4, 0, 1.7);
  const orange = mat(0xff9a2e, 0.4, 0, 1.5);
  const white = mat(0xeef4ff, 0.4, 0, 2.2);
  const crate = mat(0x2d3540, 0.6, 0.3, 0, Pattern.carbon);

  const { minX, maxX, minZ, maxZ, height: H } = ROOM;
  const W = maxX - minX, D = maxZ - minZ, cz = (minZ + maxZ) / 2;
  /** Visible box plus matching collider. */
  const block = (c: V3, s: V3, m = crate, bevel = 0.04, geo = solid) => { geo.box(c, s, m, bevel); colliders.push(aabb(c, s)); };

  shell.quad([minX, 0, maxZ], [maxX, 0, maxZ], [maxX, 0, minZ], [minX, 0, minZ], floor);
  colliders.push(aabb([0, -0.5, cz], [W + 2, 1, D + 2]));
  shell.quad([minX, 0, minZ], [maxX, 0, minZ], [maxX, H, minZ], [minX, H, minZ], wall);
  shell.quad([maxX, 0, maxZ], [minX, 0, maxZ], [minX, H, maxZ], [maxX, H, maxZ], wall);
  shell.quad([minX, 0, maxZ], [minX, 0, minZ], [minX, H, minZ], [minX, H, maxZ], wall);
  shell.quad([maxX, 0, minZ], [maxX, 0, maxZ], [maxX, H, maxZ], [maxX, H, minZ], wall);
  shell.quad([minX, H, minZ], [maxX, H, minZ], [maxX, H, maxZ], [minX, H, maxZ], mat(0x1d2129, 0.9));
  colliders.push(aabb([minX - 0.5, H / 2, cz], [1, H * 2, D]), aabb([maxX + 0.5, H / 2, cz], [1, H * 2, D]),
    aabb([0, H / 2, minZ - 0.5], [W, H * 2, 1]), aabb([0, H / 2, maxZ + 0.5], [W, H * 2, 1]),
    aabb([0, H + 0.5, cz], [W, 1, D]));

  // Ceiling beams and light fixtures
  for (let z = minZ + 3; z < maxZ; z += 6) shell.box([0, H - 0.2, z], [W, 0.3, 0.25], dark, 0.03);
  for (const x of [-7, 7]) for (const z of [-16, 1]) {
    shell.box([x, H - 0.45, z], [2.6, 0.2, 5], dark, 0.05);
    shell.box([x, H - 0.56, z], [2.3, 0.04, 4.7], white);
  }
  // Back wall: framed target bay with accent light
  shell.box([0, 3.4, minZ + 0.06], [17, 5.6, 0.08], mat(0x171b22, 0.8, 0.1, 0, Pattern.wall));
  for (const y of [0.55, 6.25]) shell.box([0, y, minZ + 0.14], [17.2, 0.08, 0.08], cyan);
  for (const x of [-8.6, 8.6]) shell.box([x, 3.4, minZ + 0.14], [0.08, 5.8, 0.08], cyan);
  for (const x of [-12.2, 12.2]) { // server-rack style side cabinets
    block([x, 1.3, minZ + 0.6], [2.4, 2.6, 1.1], dark);
    for (let i = 0; i < 6; i++) solid.box([x - 0.7 + i * 0.28, 2.3, minZ + 1.17], [0.08, 0.08, 0.02], i % 3 ? cyan : orange);
  }
  // Side walls: pillars, light strips, screens and benches
  for (const side of [-1, 1]) {
    const x = side * 14.6;
    for (let z = -24; z <= 6; z += 7.5) {
      block([x, H / 2, z], [0.8, H, 0.9], dark, 0.08);
      solid.box([x - side * 0.42, 2.7, z], [0.04, 4.6, 0.1], side < 0 ? cyan : orange);
    }
    shell.box([side * 14.95, 1.05, cz], [0.06, 0.06, D], side < 0 ? cyan : orange);
    for (const z of [-20, -5]) {
      shell.box([side * 14.9, 4, z], [0.12, 2.2, 3.8], dark, 0.04);
      shell.box([side * 14.82, 4, z], [0.02, 1.9, 3.5], mat(0x0d2a3a, 0.15, 0.3, 0.5));
      for (let i = 0; i < 7; i++) shell.box([side * 14.8, 3.35 + (i % 4) * 0.22 + i * 0.04, z - 1.4 + i * 0.45], [0.01, 0.25 + (i % 3) * 0.3, 0.22], cyan);
    }
    block([side * 13.4, 0.25, 7.5], [0.7, 0.5, 3], steel);
    // Lane dividers
    for (const z of [-4, -12]) {
      block([side * 9.2, 0.6, z], [2.2, 1.2, 0.5], crate, 0.08);
      solid.box([side * 9.2, 1.23, z], [2.1, 0.04, 0.3], side < 0 ? cyan : orange);
    }
    // Cover stacks for movement training
    block([side * 11.3, 0.55, 2], [1.4, 1.1, 1.4], crate, 0.1);
    block([side * 11.3, 1.5, 2.2], [0.9, 0.8, 0.9], crate, 0.08);
    block([side * 11, 0.45, -8], [2, 0.9, 1.2], crate, 0.1);
  }
  // Low-clearance gantry: crouch or slide underneath
  block([-11.5, 1.75, -18], [5, 0.7, 1.2], dark, 0.06);
  for (const x of [-9.1, -13.9]) block([x, 0.7, -18], [0.25, 1.4, 1.2], steel);
  solid.box([-11.5, 1.42, -17.38], [4.6, 0.05, 0.03], orange);
  // Rear wall entrance
  shell.box([0, 1.6, maxZ - 0.06], [3.2, 3.2, 0.1], dark, 0.05);
  shell.box([0, 3.3, maxZ - 0.14], [3.4, 0.07, 0.05], cyan);
  return { solid, shell, colliders };
}
