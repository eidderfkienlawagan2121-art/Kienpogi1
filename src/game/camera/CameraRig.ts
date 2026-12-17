import { DEG, M4, V3, add, clamp, damp, forwardFrom, lookAt, norm, cross } from '../core/math';
import type { PlayerController } from '../player/PlayerController';

/** Look angles, recoil offset, head bob and landing dip. */
export class CameraRig {
  yaw = 0; pitch = 0;
  recoilYaw = 0; recoilPitch = 0;
  punch = 0;
  bobPhase = 0; bobAmount = 0;
  private dip = 0;
  private roll = 0;

  reset() { this.yaw = this.pitch = this.recoilYaw = this.recoilPitch = this.punch = this.dip = this.roll = 0; }

  look(dx: number, dy: number, radPerCount: number) {
    this.yaw -= dx * radPerCount;
    this.pitch = clamp(this.pitch - dy * radPerCount, -89 * DEG, 89 * DEG);
  }
  kick(yawDeg: number, pitchDeg: number, punch: number) {
    this.recoilYaw += yawDeg * DEG;
    this.recoilPitch += pitchDeg * DEG;
    this.punch = Math.min(1.5, this.punch + punch);
  }
  update(dt: number, p: PlayerController, firing: boolean, headBob: boolean) {
    if (!firing) { this.recoilYaw = damp(this.recoilYaw, 0, 9, dt); this.recoilPitch = damp(this.recoilPitch, 0, 9, dt); }
    this.punch = damp(this.punch, 0, 14, dt);
    const moving = p.grounded && !p.sliding ? clamp(p.speed / 7, 0, 1) : 0;
    this.bobAmount = damp(this.bobAmount, moving, 8, dt);
    if (moving > 0.05) this.bobPhase += dt * (6 + p.speed * 1.05);
    if (p.landImpact > 0) this.dip = p.landImpact * 0.16;
    this.dip = damp(this.dip, 0, 9, dt);
    this.roll = damp(this.roll, p.sliding ? 4 * DEG : 0, 10, dt);
    if (!headBob) this.bobPhase = this.bobPhase % (Math.PI * 4);
  }
  /** Direction that shots travel (look plus recoil). */
  get aimYaw() { return this.yaw + this.recoilYaw; }
  get aimPitch() { return clamp(this.pitch + this.recoilPitch, -89 * DEG, 89 * DEG); }

  compute(p: PlayerController, headBob: boolean): { eye: V3; view: M4; forward: V3; up: V3; right: V3 } {
    const eye = p.eye;
    const forward = forwardFrom(this.aimYaw, this.aimPitch);
    const right = norm(cross(forward, [0, 1, 0]));
    const bob = headBob ? this.bobAmount : 0;
    eye[1] += Math.abs(Math.sin(this.bobPhase)) * 0.035 * bob - this.dip;
    const side = Math.cos(this.bobPhase) * 0.018 * bob;
    eye[0] += right[0] * side; eye[2] += right[2] * side;
    const flatUp = cross(right, forward);
    const up = norm(add(flatUp, [right[0] * Math.sin(this.roll), 0, right[2] * Math.sin(this.roll)]));
    return { eye, view: lookAt(eye, add(eye, forward), up), forward, up, right };
  }
}
