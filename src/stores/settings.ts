import { createStore, load, save } from './createStore';
import { defaultLoadouts, Loadout, WeaponId } from '../game/weapons/config';

export interface Crosshair { color: string; length: number; thickness: number; gap: number; outline: number; dot: boolean; dynamic: boolean; opacity: number }
export interface Settings {
  sensitivity: number; adsMultiplier: number; fov: number; quality: 'low' | 'medium' | 'high'; showFps: boolean;
  headBob: boolean; bhop: boolean; toggleAds: boolean; noSpread: boolean; fullscreen: boolean;
  volume: number; hitVolume: number; duration: number; targetSize: number; targetSpeed: number; targetColor: string;
  crosshair: Crosshair;
  slots: WeaponId[]; loadouts: Record<WeaponId, Loadout>;
  offset: { x: number; y: number; z: number };
}
export const defaults = (): Settings => ({
  sensitivity: 1.2, adsMultiplier: 1, fov: 103, quality: 'high', showFps: true,
  headBob: true, bhop: false, toggleAds: false, noSpread: false, fullscreen: true,
  volume: 0.7, hitVolume: 0.8, duration: 60, targetSize: 1, targetSpeed: 1, targetColor: '#2fd6ff',
  crosshair: { color: '#00ff9d', length: 7, thickness: 2, gap: 4, outline: 1, dot: false, dynamic: false, opacity: 1 },
  slots: ['rifle', 'pistol', 'precision'], loadouts: defaultLoadouts(),
  offset: { x: 0, y: 0, z: 0 },
});

const KEY = 'aimforge.settings.v1';
const saved = load<Partial<Settings>>(KEY, {});
const base = defaults();
export const useSettings = createStore<Settings>({
  ...base, ...saved,
  crosshair: { ...base.crosshair, ...saved.crosshair },
  loadouts: { ...base.loadouts, ...saved.loadouts },
  offset: { ...base.offset, ...saved.offset },
});
useSettings.subscribe(() => save(KEY, useSettings.getState()));
