/** One timed run: spawning, scoring and statistics. Pure logic, no rendering. */
import type { V3 } from '../core/math';
import type { Target, TargetManager } from '../targets/TargetManager';
import { Mode, ModeOptions, MODES, ModeId } from './modes';
import { emptyStats, summarise } from './analytics';

export class Session {
  mode: Mode;
  stats = emptyStats();
  time = 0;
  private lastKill = 0;
  private reacted = false;
  private spawnIndex = 0;
  private firstHit = new Map<Target, number>();

  constructor(id: ModeId, readonly duration: number, private targets: TargetManager, private opts: ModeOptions) {
    this.mode = MODES[id];
    targets.clear();
    for (let i = 0; i < this.mode.count; i++) this.spawn();
  }
  get remaining() { return Math.max(0, this.duration - this.time); }
  get done() { return this.time >= this.duration; }

  private spawn() {
    const spec = this.mode.spawn(this.targets, this.opts, this.time, this.spawnIndex++);
    if (this.targets.spawn(spec, this.time)) this.stats.spawned++;
  }

  update(dt: number, eye: V3, aim: V3) {
    this.time = Math.min(this.duration, this.time + dt);
    this.stats.duration = this.time;
    if (this.mode.id === 'tracking') {
      this.stats.trackTime += dt;
      if (this.targets.raycast(eye, aim)) this.stats.onTargetTime += dt;
    }
  }

  /** Call for every shot with the target it struck, or null for a miss. Returns true if it was destroyed. */
  registerShot(target: Target | null): boolean {
    const s = this.stats;
    s.shots++;
    // reaction: time from a fresh target being available to the first trigger pull
    if (!this.reacted && this.mode.id !== 'tracking') {
      const since = this.time - Math.max(this.lastKill, this.mode.count === 1 ? this.latestSpawn() : 0);
      s.reactions.push(since);
      this.reacted = true;
    }
    if (!target) { if (this.mode.id !== 'tracking') s.score = Math.max(0, s.score - 25); return false; }
    s.hits++;
    if (!this.firstHit.has(target)) {
      this.firstHit.set(target, this.time);
      if (this.mode.id === 'tracking') s.reactions.push(this.time - target.spawnedAt);
    }
    target.hp--;
    target.flash = 1;
    if (this.mode.id === 'tracking') s.score += 10;
    if (target.hp > 0) return false;

    s.kills++;
    const available = Math.max(target.spawnedAt, this.mode.id === 'tracking' ? this.firstHit.get(target)! : this.lastKill);
    const ttk = this.time - available;
    s.killTimes.push(ttk);
    if (this.mode.id !== 'tracking') s.score += 100 + Math.round(Math.max(0, 1 - ttk) * 100);
    this.firstHit.delete(target);
    target.active = false;
    this.lastKill = this.time;
    this.reacted = false;
    this.spawn();
    return true;
  }
  private latestSpawn() { return Math.max(0, ...this.targets.active.map(t => t.spawnedAt)); }

  result() { return summarise(this.mode.id, this.stats); }
}
