/** Turns weapon state plus player motion into posed first-person meshes. */
import { M4, V3, clamp, damp, lerp, mul, smooth, translation, trs, rotX, rotY, rotZ } from '../core/math';
import type { Mesh, Renderer, DrawItem } from '../core/Renderer';
import { Geo, mat } from '../core/geometry';
import { fitGlbToWeapon, GlbPart } from '../core/gltf';
import { buildWeapon, WeaponParts } from './models';
import { Loadout, WeaponId, WEAPONS, isPistol } from './config';
import { EQUIP_TIME, WeaponSystem } from './WeaponSystem';

/** Piecewise-linear keyframes: [time 0..1, values...] with smoothstep between keys. */
function keys(t: number, frames: number[][]): number[] {
  let i = 0;
  while (i < frames.length - 2 && t > frames[i + 1][0]) i++;
  const a = frames[i], b = frames[i + 1], k = smooth((t - a[0]) / (b[0] - a[0]));
  return a.slice(1).map((v, j) => lerp(v, b[j + 1], k));
}

type GroupName = 'body' | 'mag' | 'slide' | 'rightHand' | 'leftHand';
const GROUPS: GroupName[] = ['body', 'mag', 'slide', 'rightHand', 'leftHand'];

export interface PoseInput {
  dt: number; time: number; ads: number; speed: number; bobPhase: number; bobAmount: number;
  sprinting: boolean; sliding: boolean; airborne: boolean; lookDX: number; lookDY: number;
  offset: V3; hidden: boolean;
}

export class ViewModel {
  private cache = new Map<string, { parts: WeaponParts; meshes: Partial<Record<GroupName, Mesh>> }>();
  private custom = new Map<WeaponId, { parts: GlbPart[]; flip: boolean; version: number }>();
  private flash: Mesh;
  private kick = 0; private kickVel = 0;
  private swayX = 0; private swayY = 0;
  private sprint = 0; private slide = 0; private air = 0;
  private flashTime = 0; private flashRoll = 0;
  private slideBack = 0;
  muzzleWorld: V3 = [0, 0, 0];

  constructor(private renderer: Renderer) {
    const g = new Geo(), core = mat(0xfff0b0, 1, 0, 2.5), outer = mat(0xff8a1f, 1, 0, 1.6);
    g.sphere([0, 0, -0.015], 0.012, core, 10);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.tube([0, 0, 0], [Math.cos(a) * 0.045, Math.sin(a) * 0.045, -0.035], 0.007, 0.0005, outer, 6, false);
    }
    g.tube([0, 0, 0], [0, 0, -0.11], 0.014, 0.001, outer, 8, false);
    this.flash = renderer.createMesh(g);
  }

  private key(id: WeaponId, l: Loadout) { return `${id}:${l.sight}:${l.skin}:${l.model}:${this.custom.get(id)?.version ?? 0}`; }

  private get(id: WeaponId, l: Loadout) {
    const key = this.key(id, l);
    let entry = this.cache.get(key);
    if (!entry) {
      // free meshes of this weapon's previous variants
      for (const [k, v] of this.cache) if (k.startsWith(id + ':')) {
        Object.values(v.meshes).forEach(m => this.renderer.deleteMesh(m!));
        this.cache.delete(k);
      }
      const parts = buildWeapon(id, l);
      const custom = this.custom.get(id);
      if (custom) Object.assign(parts, fitGlbToWeapon(custom.parts, WEAPONS[id].length, 0, isPistol(id) ? -0.03 : -0.12, custom.flip));
      const meshes: Partial<Record<GroupName, Mesh>> = {};
      for (const name of GROUPS) if (parts[name].count) meshes[name] = this.renderer.createMesh(parts[name]);
      entry = { parts, meshes };
      this.cache.set(key, entry);
    }
    return entry;
  }

  setCustomModel(id: WeaponId, parts: GlbPart[] | null, flip = false) {
    const version = (this.custom.get(id)?.version ?? 0) + 1;
    this.custom.set(id, { parts: parts ?? [], flip, version });
    if (!parts) { this.custom.delete(id); for (const [k, v] of this.cache) if (k.startsWith(id + ':')) { Object.values(v.meshes).forEach(m => this.renderer.deleteMesh(m!)); this.cache.delete(k); } }
  }
  hasCustomModel(id: WeaponId) { return this.custom.has(id); }

  /** Clear spring state between sessions. */
  reset() { this.kick = this.kickVel = this.swayX = this.swayY = this.sprint = this.slide = this.air = this.flashTime = this.slideBack = 0; }

  fire(kickAmount: number) {
    this.kickVel += kickAmount * 26;
    this.flashTime = 0.05; this.flashRoll = Math.random() * 7; this.slideBack = 1;
  }

  /** Returns draw items in world space, posed relative to the camera matrix. */
  build(cameraWorld: M4, weapons: WeaponSystem, loadout: Loadout, p: PoseInput): DrawItem[] {
    const cfg = weapons.config, { parts, meshes } = this.get(weapons.id, loadout);
    const { dt, ads } = p;
    // recoil spring
    this.kickVel += (-this.kick * 320 - this.kickVel * 24) * dt;
    this.kick += this.kickVel * dt;
    this.slideBack = damp(this.slideBack, weapons.ammo[weapons.id] === 0 && isPistol(weapons.id) ? 1 : 0, 22, dt);
    this.swayX = damp(this.swayX, clamp(-p.lookDX * 0.00035, -0.035, 0.035), 10, dt);
    this.swayY = damp(this.swayY, clamp(p.lookDY * 0.00035, -0.03, 0.03), 10, dt);
    const busy = weapons.state !== 'ready';
    this.sprint = damp(this.sprint, p.sprinting && !busy && this.flashTime <= 0 ? 1 : 0, 10, dt);
    this.slide = damp(this.slide, p.sliding ? 1 : 0, 10, dt);
    this.air = damp(this.air, p.airborne ? 1 : 0, 8, dt);
    this.flashTime -= dt;

    const hip: V3 = isPistol(weapons.id) ? [0.13, -0.125, -0.46] : [0.16, -0.165, -0.45];
    const aim: V3 = [0, -parts.sightY, -parts.adsDistance - parts.sightZ];
    const e = smooth(ads), free = 1 - e * 0.88;
    let x = lerp(hip[0] + p.offset[0], aim[0], e), y = lerp(hip[1] + p.offset[1], aim[1], e), z = lerp(hip[2] + p.offset[2], aim[2], e);
    let rx = 0, ry = lerp(0.035, 0, e), rz = 0;

    // idle breathing, walk bob and mouse sway
    x += (Math.sin(p.time * 1.1) * 0.0015 + Math.cos(p.bobPhase) * 0.011 * p.bobAmount) * free + this.swayX * free;
    y += (Math.sin(p.time * 2.2) * 0.002 - Math.abs(Math.sin(p.bobPhase)) * 0.012 * p.bobAmount) * free + this.swayY * free;
    y += this.air * 0.012 * free;
    ry += this.swayX * 1.4 * free; rx += this.swayY * 1.2 * free; rz += this.swayX * 2 * free;
    // sprint carry and slide tilt
    const sp = this.sprint * (1 - e);
    x -= 0.05 * sp; y -= 0.03 * sp; rx -= 0.22 * sp; ry += 0.6 * sp; rz += 0.18 * sp;
    x += Math.sin(p.bobPhase) * 0.02 * sp;
    rz += this.slide * 0.3 * (1 - e); x -= this.slide * 0.02 * (1 - e);
    // recoil
    z += this.kick * cfg.animation.kick * lerp(1, 0.6, e);
    rx += this.kick * cfg.animation.rise * lerp(1, 0.25, e);

    let magOff: V3 = [0, 0, 0], leftOff: V3 = [0, 0, 0], leftRot = 0, slideZ = this.slideBack * (isPistol(weapons.id) ? 0.035 : 0.05);
    let showMag = true;
    if (weapons.state === 'equip') {
      const k = 1 - smooth(weapons.stateTime / EQUIP_TIME);
      y -= 0.22 * k; rx -= 0.8 * k; rz += 0.3 * k;
    } else if (weapons.state === 'reload') {
      const t = weapons.stateTime / cfg.reload;
      // [t, weapon x, y, pitch, roll]
      const w = keys(t, [[0, 0, 0, 0, 0], [0.14, -0.04, 0.02, 0.22, 0.5], [0.55, -0.04, 0.015, 0.25, 0.55], [0.64, -0.035, 0.035, 0.3, 0.45], [0.78, -0.02, 0.0, 0.06, -0.18], [0.86, -0.02, 0.01, 0.12, -0.2], [1, 0, 0, 0, 0]]);
      x += w[0]; y += w[1]; rx += w[2]; rz += w[3];
      // left hand: to magazine, pull down, fetch new one, insert, charge, return
      const toMag: V3 = [parts.magHome[0] - parts.leftHome[0], parts.magHome[1] - parts.leftHome[1] - 0.04, parts.magHome[2] - parts.leftHome[2]];
      const h = keys(t, [[0, 0, 0, 0], [0.18, toMag[0], toMag[1], toMag[2]], [0.34, toMag[0] - 0.09, toMag[1] - 0.28, toMag[2] + 0.06], [0.46, toMag[0] - 0.11, toMag[1] - 0.3, toMag[2] + 0.08], [0.62, toMag[0], toMag[1], toMag[2]], [0.68, toMag[0], toMag[1] + 0.012, toMag[2]], [0.8, -0.02, 0.07, -parts.leftHome[2] * 0.6], [0.88, -0.02, 0.07, -parts.leftHome[2] * 0.6 + 0.09], [1, 0, 0, 0]]);
      leftOff = h as V3;
      if (t > 0.18 && t < 0.62) magOff = [leftOff[0] - toMag[0], leftOff[1] - toMag[1], leftOff[2] - toMag[2]];
      showMag = !(t > 0.36 && t < 0.44);
      if (t > 0.8 && t < 0.92) slideZ += Math.sin(((t - 0.8) / 0.12) * Math.PI) * (isPistol(weapons.id) ? 0.04 : 0.065);
    } else if (weapons.state === 'inspect') {
      const t = weapons.stateTime / cfg.animation.inspect;
      // [t, x, y, z, pitch, yaw, roll]: show left flank, roll to the right flank, check the top
      const w = keys(t, [[0, 0, 0, 0, 0, 0, 0], [0.16, -0.085, 0.035, -0.02, 0.12, 1.15, -0.25], [0.34, -0.095, 0.045, -0.02, 0.18, 1.3, -0.15], [0.5, -0.07, 0.04, -0.02, 0.1, -0.55, 0.9], [0.66, -0.07, 0.045, -0.02, 0.16, -0.75, 1.15], [0.82, -0.07, 0.04, -0.01, 0.55, 0.15, -0.35], [1, 0, 0, 0, 0, 0, 0]]);
      x += w[0]; y += w[1]; z += w[2]; rx += w[3]; ry += w[4]; rz += w[5];
      // support hand lets go, taps the magazine, then returns
      const h = keys(t, [[0, 0, 0, 0, 0], [0.14, -0.1, -0.17, 0.08, 0.5], [0.62, -0.1, -0.17, 0.08, 0.5], [0.74, parts.magHome[0] - parts.leftHome[0], parts.magHome[1] - parts.leftHome[1] - 0.075, parts.magHome[2] - parts.leftHome[2], 0], [0.78, parts.magHome[0] - parts.leftHome[0], parts.magHome[1] - parts.leftHome[1] - 0.04, parts.magHome[2] - parts.leftHome[2], 0], [1, 0, 0, 0, 0]]);
      leftOff = [h[0], h[1], h[2]]; leftRot = h[3];
      if (t > 0.5 && t < 0.62) slideZ += Math.sin(((t - 0.5) / 0.12) * Math.PI) * 0.03;
    }

    const base = mul(cameraWorld, mul(translation(x, y, z), mul(rotY(ry), mul(rotX(rx), rotZ(rz)))));
    const world = base;
    const m = parts.muzzle;
    this.muzzleWorld = [0, 1, 2].map(i => world[i] * m[0] + world[4 + i] * m[1] + world[8 + i] * m[2] + world[12 + i]) as V3;
    if (p.hidden) return [];

    const out: DrawItem[] = [];
    const push = (name: GroupName, model: M4) => { const mesh = meshes[name]; if (mesh) out.push({ mesh, model }); };
    push('body', base);
    if (showMag) push('mag', mul(base, translation(...magOff)));
    push('slide', mul(base, translation(0, 0, slideZ)));
    push('rightHand', base);
    push('leftHand', mul(base, mul(translation(...leftOff), rotZ(leftRot))));
    if (this.flashTime > 0) out.push({ mesh: this.flash, model: mul(base, trs(parts.muzzle, 0, 0, this.flashRoll, ads > 0.5 ? 0.55 : 1)), additive: true });
    return out;
  }

  /** Rotating showcase used by the customisation screen (no hands). */
  preview(cameraWorld: M4, id: WeaponId, loadout: Loadout, time: number): DrawItem[] {
    const { meshes } = this.get(id, loadout);
    const dist = WEAPONS[id].length * 2.3 + 0.3;
    const model = mul(cameraWorld, mul(translation(0, 0.01, -dist), mul(rotX(0.12), mul(rotY(time * 0.5 + 1.2), translation(0, 0, isPistol(id) ? 0.02 : 0.1)))));
    return (['body', 'mag', 'slide'] as const).flatMap(n => (meshes[n] ? [{ mesh: meshes[n]!, model }] : []));
  }

  ejectPoint(cameraWorld: M4, weapons: WeaponSystem, loadout: Loadout, ads: number): V3 {
    const { parts } = this.get(weapons.id, loadout);
    const local: V3 = [lerp(0.16, 0, ads) + parts.eject[0], lerp(-0.165, -parts.sightY, ads) + parts.eject[1], -0.45 + parts.eject[2]];
    return [0, 1, 2].map(i => cameraWorld[i] * local[0] + cameraWorld[4 + i] * local[1] + cameraWorld[8 + i] * local[2] + cameraWorld[12 + i]) as V3;
  }
}
