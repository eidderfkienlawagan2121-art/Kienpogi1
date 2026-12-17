/**
 * Procedural stand-in weapons and hands. Weapon space: -Z is the muzzle, +Y up, origin above the trigger grip.
 * Replace at runtime with a GLB (Customize screen) or swap this builder for your own assets:
 * anything returning a WeaponParts works with the animation system.
 */
import { Geo, Material, mat, Pattern } from '../core/geometry';
import { V3, trs } from '../core/math';
import { Loadout, SKINS, WeaponId, WEAPONS } from './config';

export interface WeaponParts {
  body: Geo; mag: Geo; slide: Geo; rightHand: Geo; leftHand: Geo;
  muzzle: V3; eject: V3; sightY: number; sightZ: number; adsDistance: number;
  magHome: V3; leftHome: V3;
}

const skinMat = mat(0xc08a6a, 0.62, 0, 0, Pattern.fabric);
const glove = mat(0x1d2026, 0.75, 0.05, 0, Pattern.fabric);
const gloveHard = mat(0x343a44, 0.4, 0.4, 0, Pattern.carbon);
const sleeve = mat(0x2b3442, 0.9, 0, 0, Pattern.fabric);
const cuff = mat(0x22d3ee, 0.5, 0.1, 0.6);

/** A finger as a chain of tapered segments through the given joint positions. */
function finger(g: Geo, joints: V3[], r: number) {
  for (let i = 0; i < joints.length - 1; i++) {
    g.tube(joints[i], joints[i + 1], r * (1 - i * 0.1), r * (1 - (i + 1) * 0.1), glove, 9);
    if (i === 0) g.sphere(joints[1], r * 1.02, gloveHard, 9);
  }
}
function arm(g: Geo, wrist: V3, elbow: V3) {
  const at = (t: number): V3 => [0, 1, 2].map(i => wrist[i] + (elbow[i] - wrist[i]) * t) as V3;
  g.tube(wrist, at(0.1), 0.028, 0.031, skinMat, 14);
  g.tube(at(0.1), at(0.17), 0.035, 0.036, glove, 14);
  g.tube(at(0.155), at(0.19), 0.042, 0.043, cuff, 14);
  g.tube(at(0.19), at(0.6), 0.043, 0.055, sleeve, 14);
  g.tube(at(0.6), at(1), 0.056, 0.062, sleeve, 14);
}
/** Trigger hand wrapped around a grip centred at p. */
function gripHand(g: Geo, p: V3) {
  const [x, y, z] = p;
  g.box([x + 0.027, y, z + 0.008], [0.024, 0.082, 0.062], glove, 0.011);
  g.box([x + 0.04, y + 0.008, z + 0.008], [0.008, 0.05, 0.045], gloveHard, 0.004);
  g.box([x, y - 0.002, z + 0.036], [0.05, 0.07, 0.022], glove, 0.01);
  // trigger finger rides the trigger
  finger(g, [[x + 0.028, y + 0.038, z - 0.012], [x + 0.024, y + 0.036, z - 0.052], [x + 0.008, y + 0.026, z - 0.07], [x - 0.004, y + 0.022, z - 0.066]], 0.0105);
  for (let i = 0; i < 3; i++) {
    const h = y + 0.012 - i * 0.024;
    finger(g, [[x + 0.028, h, z - 0.012], [x + 0.014, h - 0.004, z - 0.036], [x - 0.016, h - 0.006, z - 0.035], [x - 0.028, h - 0.006, z - 0.012]], 0.0108);
  }
  finger(g, [[x - 0.008, y + 0.034, z + 0.034], [x - 0.03, y + 0.034, z + 0.008], [x - 0.028, y + 0.038, z - 0.03]], 0.013);
  arm(g, [x + 0.03, y - 0.035, z + 0.05], [x + 0.17, y - 0.19, z + 0.36]);
}
/** Support hand cupping a fore-end centred at p with half-width w. */
function supportHand(g: Geo, p: V3, w: number) {
  const [x, y, z] = p;
  g.box([x - 0.004, y - 0.022, z], [w * 1.7, 0.024, 0.082], glove, 0.011);
  for (let i = 0; i < 4; i++) {
    const dz = -0.031 + i * 0.021;
    finger(g, [[x + w * 0.7, y - 0.022, z + dz], [x + w + 0.012, y - 0.002, z + dz], [x + w + 0.009, y + 0.028, z + dz], [x + w - 0.004, y + 0.043, z + dz]], 0.0102);
  }
  finger(g, [[x - w * 0.8, y - 0.02, z + 0.02], [x - w - 0.014, y + 0.006, z - 0.002], [x - w - 0.008, y + 0.024, z - 0.034]], 0.013);
  arm(g, [x - 0.02, y - 0.042, z + 0.045], [x - 0.23, y - 0.21, z + 0.36]);
}

export function buildWeapon(id: WeaponId, loadout: Loadout): WeaponParts {
  const s = SKINS[loadout.skin];
  const pat = s.camo ? Pattern.camo : Pattern.brushed;
  const main: Material = mat(s.main, s.rough, s.metal, 0, pat);
  const accent = mat(s.accent, 0.55, 0.45, 0, Pattern.carbon);
  const steel = mat(0x4a5058, 0.3, 0.95, 0, Pattern.brushed);
  const black = mat(0x101215, 0.5, 0.6);
  const brass = mat(0xc8a04a, 0.3, 1);
  const body = new Geo(), mag = new Geo(), slide = new Geo(), rightHand = new Geo(), leftHand = new Geo();
  const compact = loadout.model === 'compact', heavy = loadout.model === 'heavy';
  const L = compact ? 0.72 : heavy ? 1.15 : 1; // barrel/fore-end length factor
  const T = heavy ? 1.14 : 1; // receiver thickness
  let muzzle: V3, eject: V3, railY: number, railZ: number, magHome: V3, leftHome: V3, support = 0.032, gripAt: V3;
  const barrel = (z0: number, z1: number, y: number, r: number, m = steel) => body.tube([0, y, z0], [0, y, z1], r, r, m, 16, false);
  const trigger = (z: number, y: number) => {
    body.tube([0, y, z - 0.032], [0, y - 0.028, z - 0.03], 0.004, 0.004, black, 6);
    body.tube([0, y - 0.028, z - 0.03], [0, y - 0.028, z + 0.02], 0.004, 0.004, black, 6);
    body.tube([0, y + 0.002, z - 0.006], [0, y - 0.018, z - 0.002], 0.0035, 0.003, steel, 6);
  };
  const grip = (z: number, y: number) => {
    body.box([0, 0, 0], [0.032, 0.11, 0.046], accent, 0.012, trs([0, y, z], -0.28));
    return [0, y + 0.004, z] as V3;
  };
  const rail = (z0: number, z1: number, y: number) => {
    for (let z = z0; z > z1; z -= 0.022) body.box([0, y, z], [0.026, 0.01, 0.012], black, 0.002);
  };

  const base = WEAPONS[id].base;
  if (base === 'rifle') {
    body.box([0, 0.012, -0.03], [0.05 * T, 0.072, 0.25], main, 0.008);
    body.box([0, -0.03, -0.02], [0.044, 0.03, 0.17], accent, 0.006);
    const foreLen = 0.24 * L, foreZ = -0.155 - foreLen / 2;
    body.box([0, 0.016, foreZ], [0.052 * T, 0.062, foreLen], main, 0.014);
    for (let i = 0; i < 5; i++) for (const x of [-1, 1]) body.box([x * 0.027 * T, 0.016, -0.18 - i * foreLen / 5.4], [0.003, 0.014, 0.028], black, 0.001);
    const tip = -0.155 - foreLen;
    barrel(tip + 0.01, tip - 0.1, 0.022, 0.011);
    body.tube([0, 0.022, tip - 0.09], [0, 0.022, tip - 0.15], 0.018, 0.018, black, 16, false);
    rail(0.08, -0.15 - foreLen, 0.053);
    body.tube([0, 0.012, 0.095], [0, 0.012, 0.2], 0.019, 0.019, steel, 14, false); // buffer tube
    body.box([0, -0.006, 0.215], [0.044, 0.09, 0.11], accent, 0.014);
    body.box([0, -0.012, 0.275], [0.05, 0.11, 0.018], black, 0.006);
    gripAt = grip(0.055, -0.085); trigger(0.0, -0.045);
    mag.box([0, 0, 0], [0.028, 0.09, 0.062], accent, 0.006, trs([0, -0.08, -0.075], 0.12));
    mag.box([0, 0, 0], [0.028, 0.08, 0.062], accent, 0.006, trs([0, -0.155, -0.092], 0.3));
    mag.box([0, 0, 0], [0.033, 0.012, 0.07], black, 0.003, trs([0, -0.197, -0.105], 0.3));
    slide.box([0.027 * T, 0.028, -0.02], [0.006, 0.022, 0.085], steel, 0.002);
    slide.box([0, 0.034, 0.1], [0.06, 0.01, 0.018], black, 0.003);
    muzzle = [0, 0.022, tip - 0.16]; eject = [0.035, 0.028, -0.02]; railY = 0.058; railZ = -0.02;
    magHome = [0, -0.1, -0.08]; leftHome = [0, -0.012, -0.155 - foreLen * 0.55]; support = 0.03 * T;
  } else if (base === 'smg') {
    body.box([0, 0.012, -0.04], [0.052 * T, 0.078, 0.23], main, 0.016);
    const tip = -0.155 - 0.09 * L;
    body.box([0, 0.012, (tip - 0.155) / 2], [0.044, 0.056, Math.abs(tip + 0.155)], accent, 0.014);
    barrel(tip, tip - 0.05, 0.02, 0.012);
    body.tube([0, 0.02, tip - 0.035], [0, 0.02, tip - 0.11 * L], 0.022, 0.022, black, 18, false);
    rail(0.05, -0.14, 0.056);
    for (const x of [-0.02, 0.02]) body.tube([x, 0.03, 0.07], [x, 0.005, 0.21], 0.006, 0.006, steel, 8);
    body.box([0, -0.01, 0.215], [0.05, 0.08, 0.018], black, 0.006);
    gripAt = grip(0.055, -0.082); trigger(0.0, -0.042);
    mag.box([0, -0.12, -0.085], [0.024, 0.19, 0.04], accent, 0.006);
    mag.box([0, -0.22, -0.085], [0.03, 0.014, 0.048], black, 0.003);
    slide.box([-0.031 * T, 0.03, -0.09], [0.018, 0.012, 0.022], steel, 0.004);
    muzzle = [0, 0.02, tip - 0.12 * L]; eject = [0.035, 0.025, -0.03]; railY = 0.061; railZ = -0.03;
    magHome = [0, -0.12, -0.085]; leftHome = [0, -0.012, tip + 0.035]; support = 0.028;
  } else if (base === 'precision') {
    const wood = loadout.model === 'compact' ? main : mat(s.main, 0.6, s.metal * 0.3, 0, s.camo ? Pattern.camo : Pattern.wood);
    body.box([0, -0.008, -0.1], [0.05 * T, 0.056, 0.4 * L], wood, 0.018);
    body.box([0, 0.028, -0.03], [0.036, 0.036, 0.22], steel, 0.014);
    const tip = -0.3 - 0.32 * L;
    barrel(-0.14, tip, 0.028, heavy ? 0.018 : 0.012);
    body.tube([0, 0.028, tip + 0.02], [0, 0.028, tip - 0.055], 0.02, 0.02, black, 14, false);
    body.box([0, -0.02, 0.16], [0.042, 0.075, 0.2], wood, 0.024, trs([0, 0, 0], -0.02));
    body.box([0, 0.022, 0.19], [0.034, 0.03, 0.11], accent, 0.012);
    body.box([0, -0.022, 0.272], [0.046, 0.105, 0.02], black, 0.008);
    gripAt = grip(0.065, -0.078); trigger(0.01, -0.042);
    mag.box([0, -0.062, -0.075], [0.03, 0.055, 0.075], accent, 0.006);
    slide.tube([0.018, 0.028, 0.045], [0.058, 0.008, 0.055], 0.006, 0.006, steel, 8);
    slide.sphere([0.064, 0.004, 0.057], 0.013, black, 12);
    for (const x of [-1, 1]) body.tube([x * 0.015, -0.035, -0.28 * L], [x * 0.02, -0.05, -0.1], 0.006, 0.006, black, 8);
    muzzle = [0, 0.028, tip - 0.06]; eject = [0.035, 0.03, 0]; railY = 0.046; railZ = -0.03;
    magHome = [0, -0.065, -0.075]; leftHome = [0, -0.026, -0.19]; support = 0.028;
  } else {
    slide.box([0, 0.022, -0.045 * L], [0.031 * T, 0.038, 0.2 * L], main, 0.007);
    for (let i = 0; i < 5; i++) for (const x of [-1, 1]) slide.box([x * 0.0162 * T, 0.022, 0.03 - i * 0.009], [0.001, 0.028, 0.004], black);
    slide.box([0.006, 0.0415, -0.03], [0.014, 0.002, 0.04], black);
    body.box([0, -0.008, -0.04 * L], [0.028, 0.026, 0.18 * L], accent, 0.006);
    barrel(-0.1, -0.147 * L - 0.004, 0.022, 0.0075, black);
    gripAt = grip(0.038, -0.062); trigger(-0.004, -0.024);
    mag.box([0, 0, 0], [0.022, 0.1, 0.032], steel, 0.003, trs([0, -0.072, 0.041], -0.28));
    mag.box([0, 0, 0], [0.034, 0.012, 0.052], black, 0.004, trs([0, -0.122, 0.056], -0.28));
    muzzle = [0, 0.022, -0.15 * L - 0.01]; eject = [0.025, 0.04, -0.03]; railY = 0.042; railZ = 0.0;
    magHome = [0, -0.075, 0.042]; leftHome = [-0.012, -0.07, 0.03]; support = 0.022;
  }

  if (id === 'headhunter') {
    // gold body with violet energy lines, like the agent's signature sidearm
    const violet = mat(0xb44cff, 0.3, 0.1, 2.4), amber = mat(0xffa21a, 0.3, 0.9, 0.7);
    for (const x of [-1, 1]) {
      slide.box([x * 0.0166 * T, 0.024, -0.06 * L], [0.0012, 0.006, 0.13 * L], violet);
      slide.box([x * 0.0166 * T, 0.036, -0.03 * L], [0.0012, 0.004, 0.07 * L], amber);
    }
    body.box([0, -0.008, -0.1 * L], [0.012, 0.012, 0.1 * L], violet, 0.003);
    body.tube([0, 0.022, -0.1], [0, 0.022, -0.15 * L - 0.012], 0.0095, 0.0095, amber, 14, false);
    body.ring([0, 0.022, -0.15 * L - 0.012], 0.011, 0.0025, violet, 18);
  }

  // Sights: each one defines the line (x = 0, y = sightY) that ADS centres on screen
  const sight = WEAPONS[id].sights.includes(loadout.sight) ? loadout.sight : WEAPONS[id].sights[0];
  const onSlide = base === 'pistol';
  const sg = onSlide ? slide : body;
  let sightY: number, sightZ = railZ, adsDistance = onSlide ? 0.36 : 0.2;
  const tritium = mat(0x6dff9a, 0.4, 0, 2.5);
  const reticle = mat(0xff1010, 0.5, 0, 1.4);
  if (sight === 'iron') {
    sightY = railY + (onSlide ? 0.011 : 0.034);
    const h = sightY - railY;
    const front = onSlide ? -0.13 * L : base === 'smg' ? -0.14 : base === 'precision' ? -0.38 * L : -0.3 * L;
    const fy = base === 'precision' ? 0.04 : railY;
    sg.box([0, (fy + sightY) / 2, front], [0.005, sightY - fy, 0.008], black, 0.001);
    sg.box([0, sightY - 0.002, front + 0.0045], [0.0024, 0.0024, 0.001], tritium);
    for (const x of [-1, 1]) {
      sg.box([x * 0.0095, railY + h / 2, 0.045], [0.008, h + 0.004, 0.01], black, 0.001);
      sg.box([x * 0.0085, sightY - 0.002, 0.0505], [0.0024, 0.0024, 0.001], tritium);
    }
    sightZ = 0.045; adsDistance = onSlide ? 0.38 : 0.24;
  } else if (sight === 'reddot') {
    sightY = railY + 0.034;
    body.box([0, railY + 0.006, railZ], [0.032, 0.012, 0.05], black, 0.003);
    body.ring([0, sightY, railZ], 0.021, 0.0035, black, 28);
    body.sphere([0, sightY, railZ], 0.0012, reticle, 8);
    body.tube([0, railY + 0.008, railZ], [0, sightY - 0.0205, railZ], 0.0035, 0.0035, black, 6, false);
  } else if (sight === 'holo') {
    sightY = railY + 0.036;
    body.box([0, railY + 0.007, railZ], [0.042, 0.014, 0.07], accent, 0.004);
    for (const x of [-1, 1]) body.box([x * 0.025, sightY - 0.002, railZ - 0.018], [0.006, 0.05, 0.018], black, 0.002);
    body.box([0, sightY + 0.024, railZ - 0.018], [0.056, 0.007, 0.022], black, 0.002);
    body.ring([0, sightY, railZ - 0.018], 0.0095, 0.0006, reticle, 28);
    body.sphere([0, sightY, railZ - 0.018], 0.0011, reticle, 8);
  } else if (sight === 'frame') {
    // open rectangular window with a glowing dot: the whole frame sits around your aim point
    sightY = railY + 0.03; sightZ = 0; adsDistance = 0.3;
    const fm = mat(0xffa21a, 0.35, 0.9, 0.9), dot = mat(0xc15bff, 0.4, 0, 2.8), w = 0.027, h = 0.02, z = -0.01;
    sg.box([0, sightY + h, z], [w * 2 + 0.004, 0.003, 0.006], fm, 0.001);
    sg.box([0, sightY - h, z], [w * 2 + 0.004, 0.003, 0.006], fm, 0.001);
    for (const x of [-1, 1]) sg.box([x * w, sightY, z], [0.003, h * 2, 0.006], fm, 0.001);
    sg.box([0, sightY, z], [0.0018, 0.0018, 0.001], dot);
  } else {
    sightY = railY + 0.046;
    body.tube([0, sightY, 0.06], [0, sightY, -0.17], 0.022, 0.022, black, 20, false);
    body.tube([0, sightY, -0.17], [0, sightY, -0.25], 0.022, 0.033, black, 20, false);
    body.tube([0, sightY, 0.06], [0, sightY, 0.11], 0.022, 0.028, black, 20, false);
    body.ring([0, sightY, 0.11], 0.028, 0.003, accent, 24);
    body.ring([0, sightY, -0.25], 0.033, 0.003, accent, 24);
    body.tube([0, sightY + 0.018, -0.04], [0, sightY + 0.045, -0.04], 0.012, 0.012, steel, 12, false);
    body.tube([0.018, sightY, -0.04], [0.042, sightY, -0.04], 0.012, 0.012, steel, 12, false);
    for (const z of [0.02, -0.11]) body.box([0, railY + 0.012, z], [0.024, 0.036, 0.022], black, 0.004);
    adsDistance = 0.22;
  }
  body.box([0.0262 * T, 0.0, 0.01], [0.0008, 0.008, 0.05], mat(0x22d3ee, 0.4, 0, 0.8));
  mag.box([0, magHome[1] + 0.052, magHome[2]], [0.012, 0.008, 0.028], brass, 0.003);
  gripHand(rightHand, gripAt);
  supportHand(leftHand, leftHome, support);
  return { body, mag, slide, rightHand, leftHand, muzzle, eject, sightY, sightZ, adsDistance, magHome, leftHome };
}
