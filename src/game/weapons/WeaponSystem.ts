/** Firing, ammo, reload and switching logic. Knows nothing about rendering. */
import { WeaponConfig, WeaponId, WEAPONS, WEAPON_IDS } from './config';

export type WeaponState = 'ready' | 'equip' | 'reload' | 'inspect';
export interface WeaponEvents {
  shot(cfg: WeaponConfig, shotIndex: number): void;
  dryFire(): void;
  reloadStage(cfg: WeaponConfig, stage: number): void;
  equipped(cfg: WeaponConfig): void;
}

export const EQUIP_TIME = 0.4;

export class WeaponSystem {
  slots: WeaponId[] = ['rifle', 'pistol', 'precision'];
  slot = 0;
  ammo = Object.fromEntries(WEAPON_IDS.map(id => [id, 0])) as Record<WeaponId, number>;
  state: WeaponState = 'ready';
  stateTime = 0;
  cooldown = 0;
  shotIndex = 0;
  private sinceShot = 9;
  private stage = 0;

  constructor(private events: WeaponEvents) { this.reset(this.slots); }

  reset(slots: WeaponId[]) {
    this.slots = [...slots]; this.slot = 0;
    for (const id of WEAPON_IDS) this.ammo[id] = WEAPONS[id].magazine;
    this.cooldown = this.shotIndex = 0;
    this.enter('equip');
  }
  get id() { return this.slots[this.slot]; }
  get config() { return WEAPONS[this.id]; }
  private enter(state: WeaponState) { this.state = state; this.stateTime = 0; this.stage = 0; }

  select(slot: number) {
    if (slot === this.slot || slot < 0 || slot >= this.slots.length) return;
    this.slot = slot; this.shotIndex = 0; this.cooldown = 0;
    this.enter('equip');
    this.events.equipped(this.config);
  }
  /** Put `id` in the current slot (swapping if it already sits in another one). */
  replaceCurrent(id: WeaponId) {
    if (id === this.id) return;
    const from = this.slots.indexOf(id);
    if (from >= 0) this.slots[from] = this.slots[this.slot];
    this.slots[this.slot] = id;
    this.shotIndex = 0; this.cooldown = 0;
    this.enter('equip');
    this.events.equipped(this.config);
  }
  reload() {
    if (this.config.infinite) return;
    if (this.state === 'reload' || this.state === 'equip' || this.ammo[this.id] >= this.config.magazine) return;
    this.enter('reload');
  }
  inspect() { if (this.state === 'ready') this.enter('inspect'); }
  cancelInspect() { if (this.state === 'inspect') this.enter('ready'); }

  /** `pressed` is true only on the frame the trigger went down. */
  trigger(held: boolean, pressed: boolean) {
    const cfg = this.config;
    if (!(cfg.auto ? held : pressed)) return;
    if (this.state === 'inspect') this.enter('ready');
    if (this.state !== 'ready' || this.cooldown > 0) return;
    if (!cfg.infinite) {
      if (this.ammo[this.id] <= 0) { if (pressed) this.events.dryFire(); this.reload(); return; }
      this.ammo[this.id]--;
    }
    this.cooldown += 60 / cfg.fireRate;
    this.events.shot(cfg, this.shotIndex);
    this.shotIndex++;
    this.sinceShot = 0;
    if (!cfg.infinite && this.ammo[this.id] === 0) this.reload();
  }

  update(dt: number) {
    // Carry negative remainder while firing so fire rate does not depend on frame rate
    this.cooldown = Math.max(this.cooldown - dt, -dt);
    this.stateTime += dt; this.sinceShot += dt;
    const cfg = this.config;
    if (this.sinceShot > Math.max(0.22, 90 / cfg.fireRate)) this.shotIndex = 0;
    if (this.state === 'equip' && this.stateTime >= EQUIP_TIME) this.enter('ready');
    else if (this.state === 'reload') {
      const t = this.stateTime / cfg.reload;
      const marks = [0.18, 0.62, 0.82];
      while (this.stage < marks.length && t >= marks[this.stage]) this.events.reloadStage(cfg, this.stage++);
      if (t >= 1) { this.ammo[this.id] = cfg.magazine; this.shotIndex = 0; this.enter('ready'); }
    } else if (this.state === 'inspect' && this.stateTime >= cfg.animation.inspect) this.enter('ready');
  }
}
