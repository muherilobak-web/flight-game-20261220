// mission.js — sortie flow: takeoff, glowing rings, lantern drop, landing, rating
import { CHECKPOINT_RINGS, WORLD } from './world.js';

export class DuskSortie {
  constructor() { this.reset(); }

  reset() {
    this.stage = 'takeoff'; // takeoff -> rings -> drop -> land -> done | failed
    this.ringIndex = 0;
    this.score = 0;
    this.combo = 0;
    this.elapsed = 0;
    this.lanternsDelivered = 0;
    this.message = 'Throttle up (Shift) and roll down the lantern runway';
    this.messageUntil = 6;
    this.ringsPassed = CHECKPOINT_RINGS.map(() => false);
    this.finishedAt = null;
  }

  get currentRing() {
    return this.stage === 'rings' ? CHECKPOINT_RINGS[this.ringIndex] : null;
  }

  get objective() {
    if (this.stage === 'takeoff') return 'TAKE OFF heading north';
    if (this.stage === 'rings') return `RING ${this.ringIndex + 1}/${CHECKPOINT_RINGS.length}: ${CHECKPOINT_RINGS[this.ringIndex].label}`;
    if (this.stage === 'drop') return 'DROP LANTERNS over the village (Space)';
    if (this.stage === 'land') return 'LAND back on the home runway';
    if (this.stage === 'done') return 'SORTIE COMPLETE';
    return 'SORTIE LOST';
  }

  targetPoint(plane) {
    const ring = this.currentRing;
    if (ring) return ring;
    if (this.stage === 'drop') return { x: -420, y: 120, z: 640 };
    if (this.stage === 'land' || this.stage === 'takeoff') return { x: WORLD.runway.x, y: 60, z: 760 };
    return plane.pos;
  }

  distanceToTarget(plane) {
    const t = this.targetPoint(plane);
    return Math.hypot(plane.pos.x - t.x, plane.pos.y - t.y, plane.pos.z - t.z);
  }

  say(text, seconds = 4) {
    this.message = text;
    this.messageUntil = this.elapsed + seconds;
  }

  update(plane, dt, events) {
    if (this.stage === 'done' || this.stage === 'failed') return;
    this.elapsed += dt;
    if (plane.crashed) {
      this.stage = 'failed';
      this.say('The courier is down. Press R to fly again.', 30);
      events.push('crashed');
      return;
    }
    if (this.stage === 'takeoff' && !plane.onGround && plane.pos.y > 95) {
      this.stage = 'rings';
      this.say('Airborne! Chase the golden ring.', 4);
      events.push('airborne');
    }
    const ring = this.currentRing;
    if (ring) {
      const d = Math.hypot(plane.pos.x - ring.x, plane.pos.y - ring.y, plane.pos.z - ring.z);
      if (d < 58) {
        this.ringsPassed[this.ringIndex] = true;
        this.combo += 1;
        const gained = 400 + this.combo * 120;
        this.score += gained;
        events.push('ring');
        this.ringIndex += 1;
        if (this.ringIndex >= CHECKPOINT_RINGS.length) {
          this.stage = 'drop';
          this.say('All rings flown! Press Space to drop lanterns over the village.', 6);
        } else {
          this.say(`Ring clean! +${gained} — next: ${CHECKPOINT_RINGS[this.ringIndex].label}`, 3.5);
        }
      }
    }
    if (this.stage === 'drop' && plane.cargo === 0) {
      this.stage = 'land';
      this.say('Lanterns away. Bring her home to the lit runway.', 5);
    }
    if (this.stage === 'land' && plane.onGround && plane.speed < 9
        && Math.abs(plane.pos.x - WORLD.runway.x) < 70
        && Math.abs(plane.pos.z - WORLD.runway.z) < 300) {
      this.stage = 'done';
      this.finishedAt = this.elapsed;
      const timeBonus = Math.max(0, Math.round(2400 - this.elapsed * 7));
      const gentleBonus = Math.round(plane.health * 9 + plane.fuel * 4);
      this.score += timeBonus + gentleBonus + this.lanternsDelivered * 250;
      this.say('Home before dark. The valley glows because of you.', 30);
      events.push('landed');
    }
  }

  registerLanternLanded(nearVillage) {
    if (nearVillage) {
      this.lanternsDelivered += 1;
      this.score += 250;
      this.say(`Lantern delivered (${this.lanternsDelivered}) +250`, 3);
    }
  }

  starRating(plane) {
    if (this.stage !== 'done') return 0;
    let stars = 1;
    if (this.score > 5200) stars += 1;
    if (this.score > 7600 && plane.health > 55) stars += 1;
    return stars;
  }

  clockText() {
    const m = Math.floor(this.elapsed / 60), s = Math.floor(this.elapsed % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  }
}
