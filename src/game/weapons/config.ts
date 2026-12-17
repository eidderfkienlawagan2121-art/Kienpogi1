/** All weapon tuning lives here. Recoil pattern entries are [yaw, pitch] in degrees per shot. */
export type WeaponId = 'rifle' | 'smg' | 'precision' | 'pistol' | 'headhunter' | 'carbine' | 'marksman' | 'handcannon' | 'stinger';
/** Which procedural body a weapon is built on. */
export type WeaponBase = 'rifle' | 'smg' | 'precision' | 'pistol';
export type SightId = 'iron' | 'reddot' | 'holo' | 'scope' | 'frame';
export type SkinId = 'graphite' | 'desert' | 'arctic' | 'crimson' | 'neon' | 'gold' | 'woodland' | 'violet';
export type ModelId = 'standard' | 'compact' | 'heavy';

export interface WeaponConfig {
  id: WeaponId; name: string; category: string; base: WeaponBase; infinite?: boolean;
  auto: boolean; fireRate: number; magazine: number; reload: number;
  adsFov: number; spread: number; adsSpread: number;
  recoil: [number, number][]; cameraPunch: number; adsTime: number;
  sound: { pitch: number; body: number; decay: number; gain: number };
  reloadSound: number;
  animation: { kick: number; rise: number; inspect: number };
  length: number; sights: SightId[];
}

const pattern = (n: number, rise: number, sway: number, ramp = 4): [number, number][] =>
  Array.from({ length: n }, (_, i) => [
    i < ramp ? 0 : Math.sin((i - ramp) * 0.42) * sway,
    i < ramp ? rise * (0.6 + i * 0.15) : rise * Math.max(0.25, 1 - (i - ramp) * 0.05),
  ]);

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  rifle: {
    id: 'rifle', name: 'VX-4 Kestrel', category: 'Assault Rifle', base: 'rifle', auto: true, fireRate: 650, magazine: 30, reload: 2.2,
    adsFov: 55, spread: 0.25, adsSpread: 0.05, recoil: pattern(30, 0.34, 0.22), cameraPunch: 0.35, adsTime: 0.18,
    sound: { pitch: 120, body: 0.16, decay: 0.16, gain: 0.55 }, reloadSound: 1,
    animation: { kick: 0.05, rise: 0.06, inspect: 3.6 }, length: 0.78, sights: ['iron', 'reddot', 'holo'],
  },
  smg: {
    id: 'smg', name: 'MP-9 Wasp', category: 'Submachine Gun', base: 'smg', auto: true, fireRate: 900, magazine: 35, reload: 1.7,
    adsFov: 62, spread: 0.45, adsSpread: 0.18, recoil: pattern(35, 0.22, 0.3), cameraPunch: 0.22, adsTime: 0.13,
    sound: { pitch: 170, body: 0.1, decay: 0.1, gain: 0.42 }, reloadSound: 1.25,
    animation: { kick: 0.032, rise: 0.04, inspect: 3.0 }, length: 0.55, sights: ['iron', 'reddot', 'holo'],
  },
  precision: {
    id: 'precision', name: 'LR-70 Harrier', category: 'Precision Rifle', base: 'precision', auto: false, fireRate: 48, magazine: 5, reload: 2.8,
    adsFov: 24, spread: 1.6, adsSpread: 0, recoil: [[0.2, 2.6]], cameraPunch: 1.2, adsTime: 0.3,
    sound: { pitch: 70, body: 0.34, decay: 0.5, gain: 0.8 }, reloadSound: 0.8,
    animation: { kick: 0.11, rise: 0.14, inspect: 4.0 }, length: 0.98, sights: ['scope', 'reddot', 'iron'],
  },
  pistol: {
    id: 'pistol', name: 'P-11 Sidewinder', category: 'Pistol', base: 'pistol', auto: false, fireRate: 400, magazine: 15, reload: 1.35,
    adsFov: 68, spread: 0.2, adsSpread: 0.04, recoil: [[0.12, 0.85], [-0.15, 0.9], [0.05, 0.95]], cameraPunch: 0.4, adsTime: 0.12,
    sound: { pitch: 150, body: 0.12, decay: 0.13, gain: 0.5 }, reloadSound: 1.1,
    animation: { kick: 0.042, rise: 0.17, inspect: 2.8 }, length: 0.24, sights: ['iron', 'reddot'],
  },
  headhunter: {
    id: 'headhunter', name: 'Headhunter', category: 'Heavy Pistol · Unlimited Ammo', base: 'pistol', infinite: true, auto: false, fireRate: 330, magazine: 8, reload: 1.2,
    adsFov: 60, spread: 0.15, adsSpread: 0, recoil: [[0.1, 0.7], [-0.12, 0.75], [0.06, 0.8]], cameraPunch: 0.35, adsTime: 0.12,
    sound: { pitch: 125, body: 0.15, decay: 0.16, gain: 0.58 }, reloadSound: 1.1,
    animation: { kick: 0.05, rise: 0.15, inspect: 2.8 }, length: 0.26, sights: ['frame', 'iron', 'reddot'],
  },
  carbine: {
    id: 'carbine', name: 'AR-2 Viper', category: 'Carbine', base: 'rifle', auto: true, fireRate: 780, magazine: 25, reload: 1.9,
    adsFov: 58, spread: 0.3, adsSpread: 0.06, recoil: pattern(25, 0.28, 0.2), cameraPunch: 0.28, adsTime: 0.15,
    sound: { pitch: 135, body: 0.13, decay: 0.13, gain: 0.5 }, reloadSound: 1.15,
    animation: { kick: 0.042, rise: 0.05, inspect: 3.4 }, length: 0.7, sights: ['iron', 'reddot', 'holo'],
  },
  marksman: {
    id: 'marksman', name: 'DMR-5 Falcon', category: 'Marksman Rifle', base: 'rifle', auto: false, fireRate: 260, magazine: 12, reload: 2.4,
    adsFov: 40, spread: 0.5, adsSpread: 0.01, recoil: [[0.1, 1.1], [-0.1, 1.15]], cameraPunch: 0.7, adsTime: 0.22,
    sound: { pitch: 95, body: 0.24, decay: 0.3, gain: 0.7 }, reloadSound: 0.95,
    animation: { kick: 0.08, rise: 0.1, inspect: 3.8 }, length: 0.9, sights: ['holo', 'reddot', 'iron'],
  },
  handcannon: {
    id: 'handcannon', name: 'HC-50 Hand Cannon', category: 'Heavy Pistol', base: 'pistol', auto: false, fireRate: 170, magazine: 7, reload: 1.8,
    adsFov: 66, spread: 0.15, adsSpread: 0, recoil: [[0.2, 2.2], [-0.25, 2.3]], cameraPunch: 0.9, adsTime: 0.14,
    sound: { pitch: 85, body: 0.3, decay: 0.35, gain: 0.75 }, reloadSound: 0.9,
    animation: { kick: 0.075, rise: 0.24, inspect: 3 }, length: 0.28, sights: ['iron', 'reddot'],
  },
  stinger: {
    id: 'stinger', name: 'MX-18 Stinger', category: 'Machine Pistol', base: 'pistol', auto: true, fireRate: 950, magazine: 20, reload: 1.4,
    adsFov: 70, spread: 0.5, adsSpread: 0.2, recoil: pattern(20, 0.3, 0.35), cameraPunch: 0.2, adsTime: 0.1,
    sound: { pitch: 180, body: 0.09, decay: 0.09, gain: 0.4 }, reloadSound: 1.3,
    animation: { kick: 0.03, rise: 0.09, inspect: 2.6 }, length: 0.24, sights: ['iron', 'reddot'],
  },
};
export const isPistol = (id: WeaponId) => WEAPONS[id].base === 'pistol';
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];
export const SKINS: Record<SkinId, { name: string; main: number; accent: number; metal: number; rough: number; camo?: boolean }> = {
  graphite: { name: 'Graphite', main: 0x2c3036, accent: 0x16181c, metal: 0.65, rough: 0.42 },
  desert: { name: 'Desert Tan', main: 0xa08a63, accent: 0x3a342a, metal: 0.25, rough: 0.6 },
  arctic: { name: 'Arctic', main: 0xd6dde4, accent: 0x3a4450, metal: 0.3, rough: 0.5 },
  crimson: { name: 'Crimson', main: 0x8c1c24, accent: 0x17181c, metal: 0.55, rough: 0.35 },
  neon: { name: 'Neon Circuit', main: 0x123a52, accent: 0x101318, metal: 0.7, rough: 0.28, camo: true },
  gold: { name: 'Champion Gold', main: 0xd9a83a, accent: 0x1b1a18, metal: 1, rough: 0.25 },
  woodland: { name: 'Woodland Camo', main: 0x5d6b44, accent: 0x24281f, metal: 0.2, rough: 0.7, camo: true },
  violet: { name: 'Violet', main: 0x4a1f7a, accent: 0x15101f, metal: 0.7, rough: 0.3 },
};
export interface Loadout { sight: SightId; skin: SkinId; model: ModelId }
export const defaultLoadouts = (): Record<WeaponId, Loadout> => ({
  rifle: { sight: 'reddot', skin: 'graphite', model: 'standard' },
  smg: { sight: 'holo', skin: 'graphite', model: 'standard' },
  precision: { sight: 'scope', skin: 'desert', model: 'standard' },
  pistol: { sight: 'iron', skin: 'graphite', model: 'standard' },
  headhunter: { sight: 'frame', skin: 'gold', model: 'standard' },
  carbine: { sight: 'reddot', skin: 'woodland', model: 'compact' },
  marksman: { sight: 'holo', skin: 'desert', model: 'heavy' },
  handcannon: { sight: 'iron', skin: 'crimson', model: 'heavy' },
  stinger: { sight: 'reddot', skin: 'violet', model: 'compact' },
});
