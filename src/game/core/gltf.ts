/** Minimal static GLB importer: meshes, node transforms and PBR factors (no textures or skinning). */
import { Geo, Material } from './geometry';
import { M4, V3, identity, mul, cross, sub, norm } from './math';

export interface GlbPart { name: string; tris: { p: V3[]; n: V3[]; m: Material }[] }

const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

function nodeMatrix(n: any): M4 {
  if (n.matrix) return new Float32Array(n.matrix);
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], s = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
  return new Float32Array([
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ]);
}

export function parseGlb(buffer: ArrayBuffer): GlbPart[] {
  const dv = new DataView(buffer);
  if (buffer.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('Not a GLB file.');
  let off = 12, json: any = null, bin = 0;
  while (off + 8 <= buffer.byteLength) {
    const length = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, off + 8, length)));
    else if (type === 0x004e4942) bin = off + 8;
    off += 8 + length;
  }
  if (!json || !bin) throw new Error('GLB is missing its JSON or binary chunk.');
  if (json.extensionsRequired?.length) throw new Error('Unsupported GLB extension: ' + json.extensionsRequired.join(', ') + '. Export without compression.');

  const read = (index: number): number[][] => {
    const acc = json.accessors[index], view = json.bufferViews[acc.bufferView], n = COMPONENTS[acc.type];
    const size = acc.componentType === 5126 || acc.componentType === 5125 ? 4 : acc.componentType === 5123 || acc.componentType === 5122 ? 2 : 1;
    const stride = view.byteStride || n * size;
    const base = bin + (view.byteOffset || 0) + (acc.byteOffset || 0);
    return Array.from({ length: acc.count }, (_, i) => Array.from({ length: n }, (_, k) => {
      const o = base + i * stride + k * size;
      if (acc.componentType === 5126) return dv.getFloat32(o, true);
      if (acc.componentType === 5125) return dv.getUint32(o, true);
      if (acc.componentType === 5123) return dv.getUint16(o, true);
      return dv.getUint8(o);
    }));
  };
  const apply = (m: M4, p: number[], w: number): V3 => [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12] * w,
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13] * w,
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14] * w,
  ];

  const parts: GlbPart[] = [];
  const visit = (i: number, parent: M4, inherited: string) => {
    const node = json.nodes[i], world = mul(parent, nodeMatrix(node));
    const name = `${inherited}/${node.name ?? ''}`.toLowerCase();
    if (node.mesh !== undefined) {
      const part: GlbPart = { name, tris: [] };
      for (const prim of json.meshes[node.mesh].primitives) {
        if (prim.mode !== undefined && prim.mode !== 4) continue;
        const pos = read(prim.attributes.POSITION);
        const nor = prim.attributes.NORMAL !== undefined ? read(prim.attributes.NORMAL) : null;
        const idx = prim.indices !== undefined ? read(prim.indices).map(a => a[0]) : pos.map((_, k) => k);
        const pbr = json.materials?.[prim.material]?.pbrMetallicRoughness ?? {};
        const c = pbr.baseColorFactor ?? [0.6, 0.6, 0.6, 1];
        // glTF factors are linear; the renderer works on display-space albedo
        const m: Material = { color: [0, 1, 2].map(k => Math.pow(c[k], 1 / 2.2)) as V3, rough: pbr.roughnessFactor ?? 0.6, metal: pbr.metallicFactor ?? 0.2 };
        for (let k = 0; k + 2 < idx.length; k += 3) {
          const p = [0, 1, 2].map(j => apply(world, pos[idx[k + j]], 1));
          const flat = norm(cross(sub(p[1], p[0]), sub(p[2], p[0])));
          const n = [0, 1, 2].map(j => nor ? norm(apply(world, nor[idx[k + j]], 0)) : flat);
          part.tris.push({ p, n, m });
        }
      }
      parts.push(part);
    }
    for (const child of node.children ?? []) visit(child, world, name);
  };
  const roots: number[] = json.scenes?.[json.scene ?? 0]?.nodes ?? json.nodes.map((_: unknown, i: number) => i);
  roots.forEach(r => visit(r, identity(), ''));
  if (!parts.some(p => p.tris.length)) throw new Error('No triangle meshes found in this GLB.');
  return parts;
}

/** Centre and scale imported parts to a weapon's length, then sort them into animation groups. */
export function fitGlbToWeapon(parts: GlbPart[], length: number, centerY: number, centerZ: number, flip: boolean) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const part of parts) for (const t of part.tris) for (const p of t.p) for (let k = 0; k < 3; k++) {
    min[k] = Math.min(min[k], p[k]); max[k] = Math.max(max[k], p[k]);
  }
  const extent = [0, 1, 2].map(k => max[k] - min[k]);
  const alongX = extent[0] > extent[2];
  const s = length / Math.max(extent[0], extent[2], 1e-6);
  const turn = (v: V3): V3 => {
    let [x, y, z] = v;
    if (alongX) [x, z] = [z, -x];
    if (flip) { x = -x; z = -z; }
    return [x, y, z];
  };
  const mid: V3 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
  const out = { body: new Geo(), mag: new Geo(), slide: new Geo() };
  const id = identity();
  for (const part of parts) {
    const geo = part.name.includes('mag') ? out.mag : /slide|bolt|charg/.test(part.name) ? out.slide : out.body;
    for (const t of part.tris) t.p.forEach((p, j) => {
      const q = turn([(p[0] - mid[0]) * s, (p[1] - mid[1]) * s, (p[2] - mid[2]) * s]);
      geo.vertex([q[0], q[1] + centerY, q[2] + centerZ], turn(t.n[j]), t.m, id);
    });
  }
  return out;
}
