/** Raw keyboard/mouse state. `pressed` sets are cleared at the end of each frame. */
export class Input {
  down = new Set<string>();
  pressed = new Set<string>();
  dx = 0; dy = 0;
  private abort = new AbortController();
  private _enabled = false;
  get enabled() { return this._enabled; }
  set enabled(v: boolean) { this._enabled = v; this.syncCursor(); }
  locked = false;

  constructor(private canvas: HTMLCanvasElement, private onEscape: () => void, private onLockLost: () => void, private onState: (locked: boolean, error: string) => void = () => {}) {
    const opts = { signal: this.abort.signal };
    window.addEventListener('keydown', e => {
      if (e.code === 'Escape') { if (!e.repeat) this.onEscape(); return; }
      if (!this.enabled) return;
      e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
    }, opts);
    window.addEventListener('keyup', e => this.down.delete(e.code), opts);
    window.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      e.preventDefault();
      if (!this.locked) { this.lock(); return; }
      this.down.add('Mouse' + e.button); this.pressed.add('Mouse' + e.button);
    }, opts);
    window.addEventListener('mouseup', e => this.down.delete('Mouse' + e.button), opts);
    window.addEventListener('mousemove', e => {
      if (!this.enabled || !this.locked) return;
      // some browsers report a single huge jump right after locking
      if (Math.abs(e.movementX) > 600 || Math.abs(e.movementY) > 600) return;
      this.dx += e.movementX; this.dy += e.movementY;
    }, opts);
    window.addEventListener('wheel', e => { if (this.enabled) this.pressed.add(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); }, opts);
    window.addEventListener('contextmenu', e => e.preventDefault(), opts);
    window.addEventListener('blur', () => this.down.clear(), opts);
    window.addEventListener('beforeunload', e => { if (this.enabled) e.preventDefault(); }, opts);
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      this.onState(this.locked, '');
      if (was && !this.locked) this.onLockLost();
    }, opts);
    document.addEventListener('pointerlockerror', () => this.lockFailed('Browser refused mouse capture. Click the screen again.'), opts);
    document.addEventListener('fullscreenchange', () => {
      if (this._enabled && !this.locked) setTimeout(() => { if (this._enabled && !this.locked) this.lock(); }, 50);
    }, opts);
  }
  private lockFailed(msg: string) { this.onState(false, msg); }
  /** The in-game crosshair is the only cursor: hide the OS one while playing. */
  private syncCursor() {
    const hide = this._enabled ? 'none' : '';
    this.canvas.style.cursor = hide;
    document.documentElement.style.cursor = hide;
    document.body.style.cursor = hide;
  }
  lock() {
    if (document.pointerLockElement === this.canvas) return;
    const plain = () => {
      try {
        const q: any = this.canvas.requestPointerLock();
        q?.catch?.((e: Error) => this.lockFailed('Mouse capture failed: ' + (e?.message || e?.name || 'unknown') + '. Click the screen again.'));
      } catch (e) { this.lockFailed('Mouse capture failed: ' + (e as Error).message); }
    };
    try {
      // unadjustedMovement disables OS mouse acceleration where supported; fall back to a normal lock if refused
      const p = (this.canvas as any).requestPointerLock({ unadjustedMovement: true });
      if (p && typeof p.catch === 'function') p.catch(plain);
    } catch { plain(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  endFrame() { this.pressed.clear(); this.dx = this.dy = 0; }
  reset() { this.down.clear(); this.endFrame(); }
  dispose() { this.abort.abort(); this._enabled = false; this.syncCursor(); }
}
