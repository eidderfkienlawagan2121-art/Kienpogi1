/** Composition root: owns the frame loop and connects input, player, weapons, targets, audio and rendering. */
import { DEG, M4, V3, clamp, damp, mul, perspective, smooth, translation, scaling, identity, add, scale, norm, lookAt } from './math';
import { Geo, mat, hex } from './geometry';
import { Renderer, DrawItem, Mesh } from './Renderer';
import { Input } from './Input';
import { parseGlb } from './gltf';
import { PlayerController, MOVE } from '../player/PlayerController';
import { CameraRig } from '../camera/CameraRig';
import { WeaponSystem } from '../weapons/WeaponSystem';
import { ViewModel } from '../weapons/ViewModel';
import { WeaponId, WeaponConfig } from '../weapons/config';
import { TargetManager } from '../targets/TargetManager';
import { Session } from '../training/Session';
import { accuracyOf } from '../training/analytics';
import { ModeId, MODES } from '../training/modes';
import { Audio } from '../audio/Audio';
import { Effects } from '../effects/Effects';
import { buildRange } from '../environments/range';
import { AABB, raycastWorld } from '../physics/collision';
import { useSettings } from '../../stores/settings';
import { useGame, addResult, emptyHud } from '../../stores/game';

const QUALITY = { low: { scale: 0.6, shadows: 0, fx: 0.4 }, medium: { scale: 0.85, shadows: 1024, fx: 0.75 }, high: { scale: 1, shadows: 2048, fx: 1 } };
/** Settings use horizontal FOV measured at 16:9, as most shooters do. */
const verticalFov = (h: number) => 2 * Math.atan(Math.tan((h * DEG) / 2) / (16 / 9));

/** Inverse of a rotation + translation matrix (turns a view matrix into the camera's world matrix). */
function invertRigid(v: M4): M4 {
  const o = identity();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = v[r * 4 + c];
  for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * v[12] + o[4 + r] * v[13] + o[8 + r] * v[14]);
  return o;
}

export class Game {
  readonly renderer: Renderer;
  readonly input: Input;
  readonly player = new PlayerController();
  readonly camera = new CameraRig();
  readonly targets = new TargetManager();
  readonly weapons: WeaponSystem;
  readonly audio = new Audio();
  private viewModel: ViewModel;
  private effects: Effects;
  private colliders: AABB[];
  private solid: Mesh; private shell: Mesh; private sphere: Mesh; private pole: Mesh;
  session: Session | null = null;
  private countdown = 0;
  private raf = 0;
  private last = 0;
  private time = 0;
  private ads = 0;
  private adsToggled = false;
  private hudTimer = 0;
  private fps = 60;
  private stepAcc = 0;
  private lastDX = 0; private lastDY = 0;
  private eye: V3 = [0, 1.65, 4];
  private forward: V3 = [0, 0, -1];
  private right: V3 = [1, 0, 0];
  private cameraWorld: M4 = identity();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas, () => this.escape(), () => this.onLockLost(), (mouseLocked, lockError) => useGame.setState({ mouseLocked, lockError }));
    this.viewModel = new ViewModel(this.renderer);
    this.effects = new Effects(this.renderer);
    const env = buildRange();
    this.colliders = env.colliders;
    this.solid = this.renderer.createMesh(env.solid);
    this.shell = this.renderer.createMesh(env.shell);
    this.sphere = this.renderer.createMesh(new Geo().sphere([0, 0, 0], 1, mat(0xffffff, 0.25, 0.15), 32));
    this.pole = this.renderer.createMesh(new Geo().tube([0, 0, 0], [0, 1, 0], 0.025, 0.025, mat(0x6b737d, 0.4, 0.9), 8, false));
    this.weapons = new WeaponSystem({
      shot: (cfg, index) => this.onShot(cfg, index),
      dryFire: () => this.audio.dryFire(),
      reloadStage: (cfg, stage) => this.audio.reload(cfg, stage),
      equipped: () => this.audio.equip(),
    });
    this.raf = requestAnimationFrame(this.frame);
  }

  // ---------- session control (called from the UI) ----------
  start(mode: ModeId) {
    const s = useSettings.getState();
    this.audio.unlock();
    this.player.reset(MODES[mode].playerStart);
    this.camera.reset();
    this.targets.clear(); this.effects.clear(); this.input.reset(); this.viewModel.reset();
    this.session = null;
    this.countdown = 3;
    this.ads = 0; this.adsToggled = false;
    this.weapons.reset(s.slots);
    useGame.setState({ mode, screen: 'playing', result: null, previewWeapon: null, weaponMenu: false, hud: emptyHud });
    this.input.enabled = true;
    if (s.fullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      // Lock the mouse only AFTER fullscreen is up: the transition drops/refuses a lock requested at the same time.
      this.graceUntil = performance.now() + 2000;
      document.documentElement.requestFullscreen()
        .then(() => {
          (navigator as any).keyboard?.lock?.(['ControlLeft', 'ControlRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);
          setTimeout(() => { if (this.input.enabled) this.input.lock(); }, 120);
        })
        .catch(() => { if (this.input.enabled) this.input.lock(); });
      return;
    }
    this.input.lock();
  }
  private graceUntil = 0;
  // ---------- weapon menu (B) ----------
  openWeaponMenu() {
    if (useGame.getState().screen !== 'playing') return;
    this.input.enabled = false; this.input.reset(); this.input.unlock();
    useGame.setState({ screen: 'paused', weaponMenu: true });
  }
  /** `resume`: B resumes straight away; Esc leaves you on the pause screen. */
  closeWeaponMenu(resume: boolean) {
    if (!useGame.getState().weaponMenu) return;
    useGame.setState({ weaponMenu: false });
    if (resume) this.resume();
  }
  chooseWeapon(id: WeaponId) {
    if (!useGame.getState().weaponMenu) return;
    this.weapons.replaceCurrent(id);
    useSettings.setState({ slots: [...this.weapons.slots] });
    useGame.setState({ weaponMenu: false });
    this.resume();
  }
  private onLockLost() {
    // a lock lost during the fullscreen transition is not a pause: just grab it again
    if (performance.now() < this.graceUntil && this.input.enabled) { setTimeout(() => this.input.lock(), 120); return; }
    this.pause();
  }
  pause() {
    if (useGame.getState().screen !== 'playing') return;
    this.input.enabled = false; this.input.reset(); this.input.unlock();
    useGame.setState({ screen: 'paused' });
  }
  resume() {
    if (useGame.getState().screen !== 'paused') return;
    this.audio.unlock();
    this.input.enabled = true; this.input.lock();
    useGame.setState({ screen: 'playing' });
  }
  private escape() {
    // Resuming needs a click: browsers do not grant mouse lock from the Esc key
    this.pause();
  }
  quit() {
    this.session = null; this.targets.clear(); this.effects.clear();
    this.input.enabled = false; this.input.unlock();
    useGame.setState({ screen: 'menu', weaponMenu: false });
  }
  private finish() {
    const result = this.session!.result();
    this.session = null; this.targets.clear();
    this.input.enabled = false; this.input.reset(); this.input.unlock();
    this.audio.beep(true);
    addResult(result);
  }
  async loadModel(id: WeaponId, file: File, flip: boolean) {
    this.viewModel.setCustomModel(id, parseGlb(await file.arrayBuffer()), flip);
  }
  resetModel(id: WeaponId) { this.viewModel.setCustomModel(id, null); }
  hasCustomModel(id: WeaponId) { return this.viewModel.hasCustomModel(id); }

  // ---------- simulation ----------
  private onShot(cfg: WeaponConfig, index: number) {
    const s = useSettings.getState();
    const ads = this.ads > 0.8;
    let spread = ads ? cfg.adsSpread : cfg.spread;
    spread += this.player.grounded ? clamp(this.player.speed / MOVE.sprint, 0, 1) * 1.4 : 2.5;
    if (s.noSpread) spread = 0;
    const d = this.camera.compute(this.player, false).forward;
    const r = Math.sqrt(Math.random()) * Math.tan(spread * DEG), a = Math.random() * Math.PI * 2;
    const up: V3 = [this.right[1] * d[2] - this.right[2] * d[1], this.right[2] * d[0] - this.right[0] * d[2], this.right[0] * d[1] - this.right[1] * d[0]];
    const dir = norm(add(d, add(scale(this.right, Math.cos(a) * r), scale(up, Math.sin(a) * r))));
    const origin = this.player.eye;

    const world = raycastWorld(origin, dir, this.colliders);
    const hit = this.targets.raycast(origin, dir);
    const struck = hit && (!world || hit.dist < world.dist) ? hit : null;
    const dist = struck ? struck.dist : world ? world.dist : 60;
    const point = add(origin, scale(dir, dist));
    const radius = struck?.target.radius ?? 0;
    const center: V3 = struck ? [...struck.target.pos] : [0, 0, 0];
    const killed = this.session?.registerShot(struck?.target ?? null) ?? false;
    if (struck) {
      if (killed) { this.effects.shatter(center, radius); this.audio.kill(); } else this.audio.hit();
      useGame.setState(g => ({ marker: { id: g.marker.id + 1, kill: killed } }));
    } else if (world) this.effects.impact(point, world.normal);

    this.audio.shot(cfg);
    this.viewModel.fire(cfg.id === 'precision' ? 1.3 : 1);
    const [ry, rp] = cfg.recoil[Math.min(index, cfg.recoil.length - 1)];
    const k = ads ? 0.7 : 1;
    this.camera.kick(ry * k, rp * k, cfg.cameraPunch);
    this.effects.tracer(this.viewModel.muzzleWorld, point);
    this.effects.casing(this.viewModel.ejectPoint(this.cameraWorld, this.weapons, s.loadouts[cfg.id], this.ads), this.right);
  }

  private simulate(dt: number) {
    const s = useSettings.getState(), input = this.input, held = (c: string) => input.down.has(c), tap = (c: string) => input.pressed.has(c);
    const cfg = this.weapons.config;
    if (tap('KeyB')) { this.openWeaponMenu(); input.endFrame(); return; }
    if (tap('Digit1')) this.weapons.select(0);
    if (tap('Digit2')) this.weapons.select(1);
    if (tap('Digit3')) this.weapons.select(2);
    if (tap('WheelDown')) this.weapons.select((this.weapons.slot + 1) % 3);
    if (tap('WheelUp')) this.weapons.select((this.weapons.slot + 2) % 3);
    if (tap('KeyR')) this.weapons.reload();
    if (tap('KeyF')) { const before = this.weapons.state; this.weapons.inspect(); if (before === 'ready') this.audio.inspect(); }

    if (tap('Mouse2')) this.adsToggled = !this.adsToggled;
    const wantsAds = (s.toggleAds ? this.adsToggled : held('Mouse2')) && this.weapons.state !== 'reload' && this.weapons.state !== 'equip';
    if (wantsAds) this.weapons.cancelInspect();
    this.ads = clamp(this.ads + (wantsAds ? dt : -dt) / cfg.adsTime, 0, 1);

    const scoped = this.scopeSight();
    const fov = s.fov + (this.adsFov(cfg, scoped) - s.fov) * smooth(this.ads);
    const zoom = Math.tan((fov * DEG) / 2) / Math.tan((s.fov * DEG) / 2);
    const radPerCount = s.sensitivity * 0.022 * DEG * (this.ads > 0.5 ? zoom * s.adsMultiplier : 1);
    this.camera.look(input.dx, input.dy, radPerCount);
    this.lastDX = input.dx; this.lastDY = input.dy;

    const wasSliding = this.player.sliding;
    this.player.update(dt, {
      forward: (held('KeyW') ? 1 : 0) - (held('KeyS') ? 1 : 0),
      right: (held('KeyD') ? 1 : 0) - (held('KeyA') ? 1 : 0),
      sprint: held('ShiftLeft') || held('ShiftRight'),
      crouch: held('ControlLeft') || held('ControlRight') || held('KeyC'),
      crouchPressed: tap('ControlLeft') || tap('ControlRight') || tap('KeyC'),
      jump: held('Space'), jumpPressed: tap('Space'),
    }, this.camera.yaw, this.colliders, { ads: wantsAds, bhop: s.bhop });
    if (this.player.sliding && !wasSliding) this.audio.slide();
    if (this.player.landImpact > 0.15) this.audio.land(this.player.landImpact);
    if (this.player.grounded && !this.player.sliding && this.player.speed > 1) {
      this.stepAcc += this.player.speed * dt;
      if (this.stepAcc > 2.2) { this.stepAcc = 0; this.audio.step(this.player.crouching ? 0.3 : this.player.sprinting ? 1 : 0.6); }
    }

    const firing = held('Mouse0');
    this.camera.update(dt, this.player, firing && this.weapons.state === 'ready' && cfg.auto, s.headBob);
    this.updateCamera();
    this.weapons.update(dt);
    if (this.countdown > 0) {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      if (this.countdown <= 0) {
        this.countdown = 0;
        this.session = new Session(useGame.getState().mode, s.duration, this.targets, { sizeScale: s.targetSize, speedScale: s.targetSpeed });
        this.audio.beep(true);
      } else if (Math.ceil(this.countdown) !== before) this.audio.beep();
    } else {
      this.weapons.trigger(firing, tap('Mouse0'));
      this.targets.update(dt);
      if (this.session) {
        this.session.update(dt, this.player.eye, this.forward);
        if (this.session.done) this.finish();
      }
    }
    input.endFrame();
  }

  private scopeSight() {
    return this.weapons.id === 'precision' && useSettings.getState().loadouts.precision.sight === 'scope' && !this.viewModel.hasCustomModel('precision');
  }
  private adsFov(cfg: WeaponConfig, scoped: boolean) { return cfg.id === 'precision' && !scoped ? 55 : cfg.adsFov; }

  private updateCamera() {
    const c = this.camera.compute(this.player, useSettings.getState().headBob);
    this.eye = c.eye; this.forward = c.forward; this.right = c.right;
    const up = c.up, f = c.forward, r = c.right;
    this.cameraWorld = new Float32Array([r[0], r[1], r[2], 0, up[0], up[1], up[2], 0, -f[0], -f[1], -f[2], 0, c.eye[0], c.eye[1], c.eye[2], 1]);
  }

  // ---------- rendering ----------
  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const raw = this.last ? (now - this.last) / 1000 : 1 / 60;
    this.last = now;
    const dt = Math.min(raw, 0.05);
    this.fps = damp(this.fps, 1 / Math.max(raw, 0.001), 2, dt);
    const { screen, previewWeapon } = useGame.getState();
    const s = useSettings.getState();
    if (screen !== 'paused') this.time += dt;
    if (screen === 'playing') this.simulate(dt);
    this.audio.volume = s.volume; this.audio.hitVolume = s.hitVolume;
    this.draw(screen === 'paused' ? 0 : dt, screen, previewWeapon);
    if (screen === 'playing' && (this.hudTimer += dt) > 1 / 30) { this.hudTimer = 0; this.publishHud(); }
  };

  private draw(dt: number, screen: string, preview: WeaponId | null) {
    const s = useSettings.getState(), q = QUALITY[s.quality];
    this.renderer.renderScale = q.scale; this.renderer.shadows = q.shadows; this.effects.quality = q.fx;
    const canvas = this.renderer.canvas, aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    const inGame = screen === 'playing' || screen === 'paused';
    const scoped = this.scopeSight();
    let view: M4, eye: V3, fov = verticalFov(s.fov);
    if (inGame) {
      const c = this.camera.compute(this.player, s.headBob);
      view = c.view; eye = c.eye;
      const e = smooth(this.ads);
      fov = verticalFov(s.fov + (this.adsFov(this.weapons.config, scoped) - s.fov) * e);
      fov += (this.player.sliding || this.player.sprinting ? 0.035 : 0) * (1 - e) + this.camera.punch * 0.008;
    } else { // slow showcase camera behind the menus
      const a = Math.sin(this.time * 0.08) * 0.35;
      eye = [Math.sin(a) * 4, 2.6, 7];
      view = lookAt(eye, [-2.5, 2.2, -14], [0, 1, 0]);
    }

    const world: DrawItem[] = [{ mesh: this.shell }, { mesh: this.solid, castShadow: true }];
    const color = hex(parseInt(s.targetColor.slice(1), 16));
    for (const t of this.targets.pool) {
      if (!t.active) continue;
      const pop = clamp(((this.session?.time ?? 0) - t.spawnedAt) / 0.09 + 0.4, 0.4, 1);
      const tracking = t.maxHp > 1;
      const tint: V3 = tracking ? [1 - (t.hp / t.maxHp) * (1 - color[0]), color[1] * (0.35 + 0.65 * t.hp / t.maxHp), color[2] * (t.hp / t.maxHp)] : color;
      world.push({ mesh: this.sphere, model: mul(translation(...t.pos), scaling(t.radius * pop)), tint, glow: 0.55 + t.flash * 1.5, castShadow: true });
      if (t.stand) world.push({ mesh: this.pole, model: mul(translation(t.pos[0], 0, t.pos[2]), scaling(1, Math.max(0, t.pos[1] - t.radius), 1)), castShadow: true });
    }
    this.effects.update(dt, world);

    let viewModel: DrawItem[] = [];
    if (inGame) {
      viewModel = this.viewModel.build(this.cameraWorld, this.weapons, s.loadouts[this.weapons.id], {
        dt, time: this.time, ads: this.ads, speed: this.player.speed, bobPhase: this.camera.bobPhase,
        bobAmount: s.headBob ? this.camera.bobAmount : 0, sprinting: this.player.sprinting && this.player.speed > MOVE.walk,
        sliding: this.player.sliding, airborne: !this.player.grounded, lookDX: this.lastDX, lookDY: this.lastDY,
        offset: [s.offset.x, s.offset.y, s.offset.z], hidden: scoped && this.ads > 0.88,
      });
      if (dt) this.lastDX = this.lastDY = 0;
    }
    const proj = perspective(fov, aspect, 0.05, 120);
    const vmFov = inGame ? verticalFov(68 - 14 * smooth(this.ads)) : verticalFov(62);
    let vmViewProj = mul(perspective(vmFov, aspect, 0.01, 10), view);
    if (!inGame && preview) {
      // turntable preview, placed in front of the showcase camera
      const inv = invertRigid(view);
      viewModel = this.viewModel.preview(inv, preview, s.loadouts[preview], this.time);
      vmViewProj = mul(perspective(verticalFov(50), aspect, 0.01, 10), view);
    }
    this.renderer.render({ view, proj, viewProj: mul(proj, view), eye, world, viewModel, viewModelViewProj: vmViewProj });
  }

  private publishHud() {
    const w = this.weapons, stats = this.session?.stats, s = useSettings.getState();
    const cfg = w.config, scoped = this.scopeSight();
    const dyn = s.crosshair.dynamic ? this.player.speed * 2 + (this.player.grounded ? 0 : 12) + this.camera.punch * 14 : 0;
    useGame.setState({
      hud: {
        time: this.session ? this.session.remaining : s.duration, score: Math.round(stats?.score ?? 0), accuracy: stats ? accuracyOf(stats) : 0,
        hits: stats?.hits ?? 0, shots: stats?.shots ?? 0, kills: stats?.kills ?? 0,
        ammo: w.ammo[w.id], magazine: cfg.magazine, weapon: w.id, slot: w.slot, state: w.state,
        reload: w.state === 'reload' ? w.stateTime / cfg.reload : 0, spreadPx: dyn, ads: this.ads,
        scoped: scoped && this.ads > 0.88, hideCrosshair: this.ads > 0.6 && !this.viewModel.hasCustomModel(w.id),
        countdown: Math.ceil(this.countdown), stance: this.player.stance, speed: this.player.speed, fps: Math.round(this.fps),
      },
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.input.dispose(); this.audio.dispose(); this.renderer.dispose();
  }
}
