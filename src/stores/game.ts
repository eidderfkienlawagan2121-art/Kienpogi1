import { createStore, load, save } from './createStore';
import type { ModeId } from '../game/training/modes';
import type { SessionResult } from '../game/training/analytics';
import type { WeaponId } from '../game/weapons/config';

export type Screen = 'menu' | 'playing' | 'paused' | 'results';
export interface Hud {
  time: number; score: number; accuracy: number; hits: number; shots: number; kills: number;
  ammo: number; magazine: number; weapon: WeaponId; slot: number; state: string; reload: number;
  spreadPx: number; ads: number; scoped: boolean; hideCrosshair: boolean; countdown: number; stance: string; speed: number; fps: number;
}
export const emptyHud: Hud = {
  time: 0, score: 0, accuracy: 0, hits: 0, shots: 0, kills: 0, ammo: 0, magazine: 0, weapon: 'rifle', slot: 0, state: 'ready', reload: 0,
  spreadPx: 0, ads: 0, scoped: false, hideCrosshair: false, countdown: 0, stance: 'stand', speed: 0, fps: 0,
};
const KEY = 'aimforge.history.v1';
export const useGame = createStore({
  screen: 'menu' as Screen,
  mode: 'gridshot' as ModeId,
  hud: emptyHud,
  marker: { id: 0, kill: false },
  result: null as SessionResult | null,
  history: load<SessionResult[]>(KEY, []),
  previewWeapon: null as WeaponId | null,
  weaponMenu: false,
  mouseLocked: false,
  lockError: '',
});
export function addResult(result: SessionResult) {
  const history = [...useGame.getState().history, result].slice(-200);
  save(KEY, history);
  useGame.setState({ result, history, screen: 'results' });
}
export function clearHistory() { save(KEY, []); useGame.setState({ history: [] }); }
