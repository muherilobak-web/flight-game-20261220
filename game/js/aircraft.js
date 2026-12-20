// aircraft.js — flight model: throttle, lift, stall, wind, damage, fuel
import { terrainHeight, isWater } from './world.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export class LanternPlane {
  constructor() { this.reset(); }

  reset() {
    this.pos = { x: 620, y: 34, z: 1170 };
    this.heading = 0;            // radians, 0 = north (-z), clockwise from above
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;              // metres per second
    this.throttle = 0;
    this.verticalSpeed = 0;
    this.fuel = 100;
    this.health = 100;
    this.cargo = 6;              // glowing lanterns aboard
    this.onGround = true;
    this.stalled = false;
    this.crashed = false;
    this.propAngle = 0;
    this.gustPhase = Math.random() * 10;
  }

  get altitudeFeet() { return Math.max(0, Math.round(this.pos.y * 3.281)); }
  get speedKnots() { return Math.round(this.speed * 1.944); }
  get headingDegrees() { return Math.round(((this.heading * 180 / Math.PI) % 360 + 360) % 360); }

  forwardVector() {
    return {
      x: Math.sin(this.heading) * Math.cos(this.pitch),
      y: Math.sin(this.pitch),
      z: -Math.cos(this.heading) * Math.cos(this.pitch),
    };
  }

  applyControls(input, dt) {
    if (input.throttleUp) this.throttle = clamp(this.throttle + dt * 0.55, 0, 1);
    if (input.throttleDown) this.throttle = clamp(this.throttle - dt * 0.7, 0, 1);
    if (input.throttleSet !== null && input.throttleSet !== undefined) {
      this.throttle = clamp(input.throttleSet, 0, 1);
    }
    const authority = clamp(this.speed / 42, 0.25, 1.15);
    const targetRoll = clamp(input.roll * 1.05, -1.15, 1.15);
    this.roll = lerp(this.roll, targetRoll, 1 - Math.exp(-dt * 3.2));
    if (!this.onGround) {
      this.pitch = clamp(this.pitch + input.pitch * dt * 0.62 * authority, -0.72, 0.62);
      if (Math.abs(input.pitch) < 0.05) this.pitch = lerp(this.pitch, 0.015, dt * 0.35);
    } else if (this.speed > 34 && input.pitch > 0.25) {
      this.pitch = clamp(this.pitch + dt * 0.5, 0, 0.3); // rotate for takeoff
    }
    const turnRate = Math.tan(clamp(this.roll, -1, 1)) * 9.81 / Math.max(24, this.speed);
    if (!this.onGround) this.heading += turnRate * dt;
    else this.heading += input.yaw * dt * clamp(this.speed / 30, 0, 0.5);
    this.heading += input.yaw * dt * 0.12 * authority * (this.onGround ? 0 : 1);
  }

  stepPhysics(dt, time) {
    if (this.crashed) return;
    const enginePower = this.fuel > 0 ? this.throttle : 0;
    const thrust = enginePower * 15.5;
    const drag = 0.0038 * this.speed * this.speed + (this.stalled ? 2.4 : 0);
    const gravityAlongPath = -9.81 * Math.sin(this.pitch) * 0.82;
    this.speed = clamp(this.speed + (thrust - drag + gravityAlongPath) * dt, 0, 118);
    this.fuel = Math.max(0, this.fuel - enginePower * dt * 0.32);
    this.propAngle += dt * (4 + enginePower * 95);

    const liftSpeed = 30;
    this.stalled = !this.onGround && this.speed < liftSpeed;
    if (this.stalled) this.pitch = clamp(this.pitch - dt * 0.55, -0.72, 0.62);

    const wind = this.windAt(time);
    const fwd = this.forwardVector();
    const sink = this.stalled ? -13 : (this.speed < liftSpeed ? -4.5 : 0);
    const vx = fwd.x * this.speed + wind.x;
    const vz = fwd.z * this.speed + wind.z;
    const vy = fwd.y * this.speed + sink + wind.y;
    this.verticalSpeed = lerp(this.verticalSpeed, vy, 1 - Math.exp(-dt * 4));
    this.pos.x += vx * dt;
    this.pos.z += vz * dt;
    this.pos.y += vy * dt;
    this.pos.x = clamp(this.pos.x, -2150, 2150);
    this.pos.z = clamp(this.pos.z, -2150, 2150);
    this.pos.y = Math.min(this.pos.y, 980);
    this.resolveGroundContact(dt);
  }

  windAt(time) {
    this.gustPhase += 0.016;
    const gust = Math.sin(time * 0.7 + this.gustPhase) * Math.sin(time * 0.23);
    return { x: 2.6 + gust * 2.2, y: Math.sin(time * 1.7 + this.pos.x * 0.01) * 0.9, z: 1.1 + gust };
  }

  resolveGroundContact(dt) {
    const ground = terrainHeight(this.pos.x, this.pos.z);
    const floor = Math.max(ground, 3) + 3.2;
    if (this.pos.y <= floor) {
      const hardLanding = this.verticalSpeed < -11 || Math.abs(this.roll) > 0.55;
      const tooFastSideways = Math.abs(this.roll) > 0.8 && this.speed > 30;
      if (!this.onGround && (hardLanding || tooFastSideways) && this.speed > 12) {
        this.health -= hardLanding ? 46 : 28;
        if (this.health <= 0 || this.verticalSpeed < -19) { this.crashed = true; }
      }
      if (isWater(this.pos.x, this.pos.z, ground) && this.speed > 16) {
        this.health -= 60 * dt * 10;
        if (this.health <= 0) this.crashed = true;
      }
      this.pos.y = floor;
      this.onGround = true;
      this.pitch = lerp(this.pitch, 0, dt * 6);
      this.roll = lerp(this.roll, 0, dt * 6);
      const rollingDrag = this.throttle > 0.55 ? 0.4 : 5.5;
      this.speed = Math.max(0, this.speed - rollingDrag * dt);
    } else if (this.pos.y > floor + 2.5) {
      this.onGround = false;
    }
  }

  dropLantern() {
    if (this.cargo <= 0 || this.onGround) return null;
    this.cargo -= 1;
    const fwd = this.forwardVector();
    return {
      x: this.pos.x, y: this.pos.y - 3, z: this.pos.z,
      vx: fwd.x * this.speed * 0.55, vy: -2, vz: fwd.z * this.speed * 0.55,
      lit: true, sway: Math.random() * 6.28,
    };
  }
}
