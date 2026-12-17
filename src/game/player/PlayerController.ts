import { V3, clamp, damp } from '../core/math';
import { AABB, isBlocked, moveAndCollide } from '../physics/collision';

export interface MoveInput { forward: number; right: number; sprint: boolean; crouch: boolean; jump: boolean; jumpPressed: boolean; crouchPressed: boolean }
export const MOVE = {
  walk: 4.6, sprint: 7.2, crouch: 2.3, ads: 2.8, jump: 5.4, gravity: 15.5,
  accel: 12, friction: 8, airAccel: 30, airCap: 0.9, maxAir: 11,
  standHeight: 1.8, crouchHeight: 1.15, eyeOffset: 0.15,
  slideBoost: 9.6, slideTime: 0.85, slideFriction: 1.5, slideCooldown: 0.6,
};
export type Stance = 'stand' | 'crouch' | 'slide' | 'air';

export class PlayerController {
  pos: V3 = [0, 0, 4];
  vel: V3 = [0, 0, 0];
  height = MOVE.standHeight;
  grounded = true;
  sliding = false;
  sprinting = false;
  crouching = false;
  landImpact = 0;
  private slideLeft = 0;
  private slideCd = 0;

  reset(pos: V3 = [0, 0, 4]) {
    this.pos = [...pos]; this.vel = [0, 0, 0]; this.height = MOVE.standHeight;
    this.grounded = true; this.sliding = this.sprinting = this.crouching = false; this.slideLeft = this.slideCd = 0;
  }
  get eye(): V3 { return [this.pos[0], this.pos[1] + this.height - MOVE.eyeOffset, this.pos[2]]; }
  get speed() { return Math.hypot(this.vel[0], this.vel[2]); }
  get stance(): Stance { return !this.grounded ? 'air' : this.sliding ? 'slide' : this.crouching ? 'crouch' : 'stand'; }

  update(dt: number, input: MoveInput, yaw: number, boxes: AABB[], opts: { ads: boolean; bhop: boolean }) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    let wx = fx * input.forward + rx * input.right, wz = fz * input.forward + rz * input.right;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    this.slideCd = Math.max(0, this.slideCd - dt);
    this.sprinting = input.sprint && input.forward > 0 && !input.crouch && !opts.ads && this.grounded;

    // Slide: crouch pressed while moving fast on the ground
    if (input.crouchPressed && this.grounded && !this.sliding && this.slideCd === 0 && this.speed > MOVE.walk * 1.15) {
      this.sliding = true; this.slideLeft = MOVE.slideTime;
      const k = MOVE.slideBoost / this.speed;
      this.vel[0] *= k; this.vel[2] *= k;
    }
    if (this.sliding) {
      this.slideLeft -= dt;
      if (this.slideLeft <= 0 || !input.crouch || this.speed < MOVE.crouch) { this.sliding = false; this.slideCd = MOVE.slideCooldown; }
    }

    const canStand = !isBlocked(this.pos, MOVE.standHeight, boxes);
    this.crouching = input.crouch || this.sliding || (!canStand && this.height < MOVE.standHeight - 0.01);
    const target = this.crouching ? MOVE.crouchHeight : MOVE.standHeight;
    this.height = damp(this.height, target, 14, dt);

    // With bunny hop on, holding jump re-jumps on landing before friction applies
    const wantsJump = input.jumpPressed || (opts.bhop && input.jump);
    const jumping = wantsJump && this.grounded && canStand;

    if (this.grounded && !jumping) {
      if (this.sliding) {
        const f = Math.exp(-MOVE.slideFriction * dt);
        this.vel[0] *= f; this.vel[2] *= f;
      } else {
        const max = this.crouching ? MOVE.crouch : opts.ads ? MOVE.ads : this.sprinting ? MOVE.sprint : MOVE.walk;
        const rate = wl > 0 ? MOVE.accel : MOVE.friction;
        this.vel[0] = damp(this.vel[0], wx * max * Math.min(1, wl), rate, dt);
        this.vel[2] = damp(this.vel[2], wz * max * Math.min(1, wl), rate, dt);
      }
    } else if (wl > 0) {
      // Source-style air strafing: only add speed along the wish direction up to a small cap
      const along = this.vel[0] * wx + this.vel[2] * wz;
      const gain = clamp(MOVE.airCap - along, 0, MOVE.airAccel * dt);
      this.vel[0] += wx * gain; this.vel[2] += wz * gain;
      const s = this.speed, cap = opts.bhop ? MOVE.maxAir : MOVE.slideBoost;
      if (s > cap) { this.vel[0] *= cap / s; this.vel[2] *= cap / s; }
    }

    if (jumping) { this.vel[1] = MOVE.jump; this.grounded = false; this.sliding = false; }
    this.vel[1] -= MOVE.gravity * dt;
    const fall = this.vel[1];
    const wasGrounded = this.grounded;
    this.grounded = moveAndCollide(this.pos, this.vel, this.height, boxes, dt);
    this.landImpact = !wasGrounded && this.grounded ? clamp(-fall / 12, 0, 1) : 0;
  }
}
