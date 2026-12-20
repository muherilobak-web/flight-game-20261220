// render.js — software-3D dusk renderer: sky, terrain mesh, city, rings, aircraft
import { WORLD, terrainHeight, terrainColor, isWater, riverCenterX, CHECKPOINT_RINGS } from './world.js';
import { clamp, lerp } from './aircraft.js';

export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
export function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
export function cssRgb(c, alpha = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}
const FOG = [66, 42, 86];
const SUN_DIR = (() => { const v = [-0.86, 0.30, -0.34]; const l = Math.hypot(...v); return v.map(x => x / l); })();

export class DuskRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width; this.H = canvas.height;
    this.focal = this.H * 0.92;
    this.buildTerrainMesh();
    this.stars = Array.from({ length: 180 }, (_, i) => ({
      az: (Math.sin(i * 91.7) * 0.5 + 0.5) * Math.PI * 2,
      el: 0.18 + (Math.sin(i * 47.3) * 0.5 + 0.5) * 1.1,
      r: 0.7 + (i % 3) * 0.55,
    }));
  }

  buildTerrainMesh() {
    const N = 92, size = WORLD.size, step = size / N;
    this.meshN = N; this.meshStep = step;
    this.heights = new Float32Array((N + 1) * (N + 1));
    this.cellColors = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      this.heights[j * (N + 1) + i] = terrainHeight(-size / 2 + i * step, -size / 2 + j * step);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -size / 2 + (i + 0.5) * step, z = -size / 2 + (j + 0.5) * step;
      const h = terrainHeight(x, z);
      const slope = Math.abs(terrainHeight(x + step, z) - h) / step + Math.abs(terrainHeight(x, z + step) - h) / step;
      const base = terrainColor(x, z, h, slope);
      if (!base) { this.cellColors.push(null); continue; }
      let rgb = hexRgb(base);
      const gx = (terrainHeight(x + step, z) - terrainHeight(x - step, z)) / (2 * step);
      const gz = (terrainHeight(x, z + step) - terrainHeight(x, z - step)) / (2 * step);
      const nl = Math.hypot(gx, 1, gz);
      const light = clamp((-gx * SUN_DIR[0] + SUN_DIR[1] - gz * SUN_DIR[2]) / nl, 0, 1);
      const warm = [255, 166, 88], shade = [38, 34, 74];
      rgb = mixRgb(mixRgb(rgb, shade, 0.34), mixRgb(rgb, warm, 0.42), light);
      this.cellColors.push(rgb);
    }
  }

  setCamera(camera) {
    this.cam = camera;
    const { yaw, pitch, roll } = camera;
    const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    let r0 = [-f[2], 0, f[0]];
    const rl = Math.hypot(r0[0], r0[2]) || 1; r0 = [r0[0] / rl, 0, r0[2] / rl];
    const u0 = [r0[1] * f[2] - r0[2] * f[1], r0[2] * f[0] - r0[0] * f[2], r0[0] * f[1] - r0[1] * f[0]];
    const cr = Math.cos(roll), sr = Math.sin(roll);
    this.fwd = f;
    this.right = [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, r0[2] * cr - u0[2] * sr];
    this.up = [r0[0] * sr + u0[0] * cr, r0[1] * sr + u0[1] * cr, r0[2] * sr + u0[2] * cr];
  }

  project(x, y, z) {
    const dx = x - this.cam.pos.x, dy = y - this.cam.pos.y, dz = z - this.cam.pos.z;
    const cz = dx * this.fwd[0] + dy * this.fwd[1] + dz * this.fwd[2];
    if (cz < 3) return null;
    const cx = dx * this.right[0] + dy * this.right[1] + dz * this.right[2];
    const cy = dx * this.up[0] + dy * this.up[1] + dz * this.up[2];
    return { x: this.W / 2 + cx / cz * this.focal, y: this.H / 2 - cy / cz * this.focal, z: cz };
  }

  polygon(points, fill, stroke = null) {
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.stroke(); }
  }

  fogged(rgb, depth, alpha = 1) {
    const t = clamp((depth - 650) / 3200, 0, 0.68);
    return cssRgb(mixRgb(rgb, FOG, t), alpha);
  }

  drawSky(time) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, this.H);
    grad.addColorStop(0, '#171238');
    grad.addColorStop(0.34, '#3d2568');
    grad.addColorStop(0.55, '#8a3d72');
    grad.addColorStop(0.72, '#e0654f');
    grad.addColorStop(0.86, '#ffb35c');
    grad.addColorStop(1, '#ffd98a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.W, this.H);
    for (const star of this.stars) {
      const p = this.project(
        this.cam.pos.x + Math.sin(star.az) * Math.cos(star.el) * 6000,
        this.cam.pos.y + Math.sin(star.el) * 6000,
        this.cam.pos.z - Math.cos(star.az) * Math.cos(star.el) * 6000);
      if (p && p.y < this.H * 0.5) {
        ctx.fillStyle = `rgba(255,244,214,${0.35 + 0.3 * Math.sin(time * 2 + star.az * 9)})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, star.r, 0, 6.29); ctx.fill();
      }
    }
    const sun = this.project(
      this.cam.pos.x + SUN_DIR[0] * 6000, this.cam.pos.y + SUN_DIR[1] * 6000 - 420,
      this.cam.pos.z + SUN_DIR[2] * 6000);
    if (sun) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 255);
      glow.addColorStop(0, 'rgba(255,236,180,0.95)');
      glow.addColorStop(0.18, 'rgba(255,176,92,0.55)');
      glow.addColorStop(1, 'rgba(255,120,80,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 255, sun.y - 255, 510, 510);
      ctx.fillStyle = '#fff3c4';
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, 6.29); ctx.fill();
    }
  }

  drawTerrain() {
    const N = this.meshN, step = this.meshStep, size = WORLD.size;
    const projected = new Array((N + 1) * (N + 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      projected[j * (N + 1) + i] = this.project(
        -size / 2 + i * step, this.heights[j * (N + 1) + i], -size / 2 + j * step);
    }
    const cells = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const color = this.cellColors[j * N + i];
      if (!color) continue;
      const a = projected[j * (N + 1) + i], b = projected[j * (N + 1) + i + 1];
      const c = projected[(j + 1) * (N + 1) + i + 1], d = projected[(j + 1) * (N + 1) + i];
      if (!a || !b || !c || !d) continue;
      const depth = (a.z + b.z + c.z + d.z) / 4;
      if (depth > 3800) continue;
      if (Math.max(a.x, b.x, c.x, d.x) < -80 || Math.min(a.x, b.x, c.x, d.x) > this.W + 80) continue;
      if (Math.max(a.y, b.y, c.y, d.y) < -80 || Math.min(a.y, b.y, c.y, d.y) > this.H + 80) continue;
      cells.push({ a, b, c, d, color, depth });
    }
    cells.sort((p, q) => q.depth - p.depth);
    for (const cell of cells) {
      const fill = this.fogged(cell.color, cell.depth);
      this.polygon([cell.a, cell.b, cell.c, cell.d], fill, fill);
    }
  }

  drawWater(time) {
    const ctx = this.ctx;
    const quads = [];
    for (let z = -2200; z < 2200; z += 110) {
      const x1 = riverCenterX(z), x2 = riverCenterX(z + 110);
      quads.push([[x1 - 66, 5, z], [x1 + 66, 5, z], [x2 + 66, 5, z + 110], [x2 - 66, 5, z + 110]]);
    }
    for (let gx = -2200; gx < -980; gx += 170) for (let gz = -2200; gz < 2200; gz += 170) {
      quads.push([[gx, 3, gz], [gx + 170, 3, gz], [gx + 170, 3, gz + 170], [gx, 3, gz + 170]]);
    }
    const drawn = [];
    for (const quad of quads) {
      const pts = quad.map(p => this.project(p[0], p[1], p[2]));
      if (pts.some(p => !p)) continue;
      const depth = pts.reduce((s, p) => s + p.z, 0) / 4;
      if (depth > 3800) continue;
      drawn.push({ pts, depth, sparkle: Math.sin(quad[0][2] * 0.05 + time * 2.2) });
    }
    drawn.sort((a, b) => b.depth - a.depth);
    for (const q of drawn) {
      const base = mixRgb([38, 62, 118], [255, 150, 84], 0.30 + q.sparkle * 0.16);
      this.polygon(q.pts, this.fogged(base, q.depth, 0.94));
    }
  }

  drawRunway(time) {
    const rw = WORLD.runway, ctx = this.ctx;
    const y = 31.5, halfL = rw.length / 2, halfW = rw.width / 2;
    const corners = [
      [rw.x - halfW, y, rw.z - halfL], [rw.x + halfW, y, rw.z - halfL],
      [rw.x + halfW, y, rw.z + halfL], [rw.x - halfW, y, rw.z + halfL],
    ].map(p => this.project(p[0], p[1], p[2]));
    if (corners.every(Boolean)) {
      this.polygon(corners, '#33304a');
      for (let i = 0; i < 9; i++) { // centreline dashes
        const z0 = rw.z - halfL + 36 + i * 56;
        const dash = [[rw.x - 2.4, y + 0.4, z0], [rw.x + 2.4, y + 0.4, z0],
          [rw.x + 2.4, y + 0.4, z0 + 26], [rw.x - 2.4, y + 0.4, z0 + 26]]
          .map(p => this.project(p[0], p[1], p[2]));
        if (dash.every(Boolean)) this.polygon(dash, 'rgba(255,244,200,0.92)');
      }
      const num = this.project(rw.x, y + 0.5, rw.z + halfL - 70);
      if (num && num.z < 900) {
        ctx.fillStyle = 'rgba(255,244,200,0.95)';
        ctx.font = `bold ${clamp(9000 / num.z, 8, 44)}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillText('27', num.x, num.y);
      }
    }
    for (let i = 0; i <= 10; i++) { // lantern edge lights, chasing toward takeoff
      const z = rw.z - halfL + i * (rw.length / 10);
      for (const side of [-1, 1]) {
        const p = this.project(rw.x + side * (halfW + 7), y + 3, z);
        if (!p || p.z > 2600) continue;
        const chase = 0.55 + 0.45 * Math.sin(time * 5 - i * 0.9);
        const r = clamp(260 / p.z, 1.2, 6);
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.2);
        glow.addColorStop(0, `rgba(255,196,92,${0.85 * chase})`);
        glow.addColorStop(1, 'rgba(255,150,60,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(p.x, p.y, r * 4.2, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#ffe9b0';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
      }
    }
  }

  drawCity(buildings, time) {
    const ctx = this.ctx;
    const visible = [];
    for (const b of buildings) {
      const base = terrainHeight(b.x, b.z);
      const p = this.project(b.x, base + b.h / 2, b.z);
      if (!p || p.z > 3200) continue;
      visible.push({ b, base, depth: p.z });
    }
    visible.sort((a, b2) => b2.depth - a.depth);
    const wallTones = [[86, 62, 92], [104, 72, 88], [72, 66, 104], [118, 84, 84], [92, 78, 110]];
    for (const { b, base, depth } of visible) {
      const hw = b.w / 2, hd = b.d / 2, top = base + b.h;
      const corners = {
        a: [b.x - hw, base, b.z - hd], b: [b.x + hw, base, b.z - hd],
        c: [b.x + hw, base, b.z + hd], d: [b.x - hw, base, b.z + hd],
        aT: [b.x - hw, top, b.z - hd], bT: [b.x + hw, top, b.z - hd],
        cT: [b.x + hw, top, b.z + hd], dT: [b.x - hw, top, b.z + hd],
      };
      const P = {};
      let ok = true;
      for (const k in corners) { P[k] = this.project(...corners[k]); if (!P[k]) ok = false; }
      if (!ok) continue;
      const tone = wallTones[Math.floor(b.tone * wallTones.length) % wallTones.length];
      const faces = [
        { pts: [P.a, P.b, P.bT, P.aT], shade: 0.82, win: [corners.a, corners.b, corners.bT, corners.aT] },
        { pts: [P.b, P.c, P.cT, P.bT], shade: 1.0, win: [corners.b, corners.c, corners.cT, corners.bT] },
        { pts: [P.c, P.d, P.dT, P.cT], shade: 0.66, win: [corners.c, corners.d, corners.dT, corners.cT] },
        { pts: [P.d, P.a, P.aT, P.dT], shade: 0.92, win: [corners.d, corners.a, corners.aT, corners.dT] },
      ];
      faces.sort((f1, f2) => (f2.pts[0].z + f2.pts[2].z) - (f1.pts[0].z + f1.pts[2].z));
      for (const face of faces.slice(2)) {
        const col = tone.map(v => v * face.shade + 26);
        this.polygon(face.pts, this.fogged(col, depth));
        if (depth < 1500) this.drawWindows(face.win, b, depth, time);
      }
      this.polygon([P.aT, P.bT, P.cT, P.dT], this.fogged([92, 68, 88], depth));
      if (b.h > 150) { // rooftop beacon
        const p = this.project(b.x, top + 5, b.z);
        if (p && Math.sin(time * 3 + b.seed) > 0.2) {
          ctx.fillStyle = 'rgba(255,92,92,0.95)';
          ctx.beginPath(); ctx.arc(p.x, p.y, clamp(240 / p.z, 1.2, 4.5), 0, 6.29); ctx.fill();
        }
      }
    }
    // lighthouse on the point, sweeping beam
    const lh = { x: -1120, z: -620 };
    const lhBase = Math.max(terrainHeight(lh.x, lh.z), 4);
    const lhTop = this.project(lh.x, lhBase + 92, lh.z);
    const lhFoot = this.project(lh.x, lhBase, lh.z);
    if (lhTop && lhFoot && lhTop.z < 3400) {
      // tapered tower (wide foot, narrow lamp room) so it reads as a
      // lighthouse, not a pole, even from a few hundred metres out
      const axisX = lhTop.x - lhFoot.x, axisY = lhTop.y - lhFoot.y;
      const axisLen = Math.hypot(axisX, axisY) || 1;
      const perpX = -axisY / axisLen, perpY = axisX / axisLen;
      const halfAt = (t) => clamp(4600 / lhTop.z, 2.5, 17) * (1 - t * 0.45);
      const edge = (t, side) => ({
        x: lerp(lhFoot.x, lhTop.x, t) + perpX * halfAt(t) * side,
        y: lerp(lhFoot.y, lhTop.y, t) + perpY * halfAt(t) * side,
      });
      this.polygon([edge(0, -1), edge(0, 1), edge(1, 1), edge(1, -1)],
        this.fogged([240, 226, 205], lhTop.z), 'rgba(58,32,52,0.45)');
      this.polygon([edge(0.40, -1), edge(0.40, 1), edge(0.62, 1), edge(0.62, -1)],
        'rgba(196,64,64,0.92)');
      this.polygon([edge(0.80, -1), edge(0.80, 1), edge(0.92, 1), edge(0.92, -1)],
        'rgba(196,64,64,0.85)');
      this.polygon([edge(0.98, -1.25), edge(0.98, 1.25), edge(1.10, 0)],
        'rgba(46,32,64,0.95)'); // lamp-room cap
      const beamA = time * 0.5;
      const beamEnd = this.project(lh.x + Math.sin(beamA) * 620, lhBase + 84, lh.z - Math.cos(beamA) * 620);
      if (beamEnd) {
        const grad = ctx.createLinearGradient(lhTop.x, lhTop.y, beamEnd.x, beamEnd.y);
        grad.addColorStop(0, 'rgba(255,240,180,0.26)');
        grad.addColorStop(1, 'rgba(255,240,180,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(lhTop.x, lhTop.y);
        ctx.lineTo(beamEnd.x, beamEnd.y - 26);
        ctx.lineTo(beamEnd.x, beamEnd.y + 26);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#fff2bc';
      ctx.beginPath(); ctx.arc(lhTop.x, lhTop.y, clamp(720 / lhTop.z, 2.5, 11), 0, 6.29); ctx.fill();
    }
  }

  drawWindows(corners, building, depth, time) {
    const ctx = this.ctx;
    const cols = 4, rows = clamp(Math.floor(building.h / 24), 2, 9);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const lit = Math.sin(building.seed + r * 12.9 + c * 78.2) > -0.35;
      if (!lit) continue;
      const u = (c + 0.5) / cols, v = (r + 0.5) / rows;
      const x = lerp(lerp(corners[0][0], corners[1][0], u), lerp(corners[3][0], corners[2][0], u), v);
      const y = lerp(lerp(corners[0][1], corners[1][1], u), lerp(corners[3][1], corners[2][1], u), v);
      const z = lerp(lerp(corners[0][2], corners[1][2], u), lerp(corners[3][2], corners[2][2], u), v);
      const p = this.project(x, y, z);
      if (!p) continue;
      const flicker = 0.78 + 0.22 * Math.sin(time * 1.3 + building.seed + r * 3 + c);
      ctx.fillStyle = `rgba(255,${198 + Math.floor(30 * flicker)},110,${0.92 * flicker})`;
      const s = clamp(430 / depth, 1.2, 6);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s * 1.25);
    }
  }

  drawForest(trees) {
    const ctx = this.ctx;
    const visible = [];
    for (const t of trees) {
      const p = this.project(t.x, t.h + 14 * t.s, t.z);
      if (!p || p.z > 2100 || p.x < -60 || p.x > this.W + 60 || p.y < -80 || p.y > this.H + 60) continue;
      visible.push({ t, p });
    }
    visible.sort((a, b) => b.p.z - a.p.z);
    for (const { t, p } of visible) {
      const hPx = 30 * t.s * this.focal / p.z;
      const wPx = hPx * 0.42;
      const trunk = this.project(t.x, t.h, t.z);
      if (!trunk) continue;
      ctx.fillStyle = this.fogged([34, 66, 44], p.z);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - hPx * 0.55);
      ctx.lineTo(p.x - wPx, trunk.y);
      ctx.lineTo(p.x + wPx, trunk.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = this.fogged([52, 96, 58], p.z, 0.85);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - hPx * 0.55);
      ctx.lineTo(p.x - wPx * 0.55, trunk.y - hPx * 0.28);
      ctx.lineTo(p.x + wPx * 0.2, trunk.y - hPx * 0.28);
      ctx.closePath(); ctx.fill();
    }
  }

  drawRings(mission, time) {
    const ctx = this.ctx;
    CHECKPOINT_RINGS.forEach((ring, idx) => {
      const isCurrent = mission.stage === 'rings' && idx === mission.ringIndex;
      const passed = mission.ringsPassed[idx];
      const center = this.project(ring.x, ring.y, ring.z);
      if (!center || center.z > 3600) return;
      const radius = 56 + (isCurrent ? Math.sin(time * 3.2) * 3.5 : 0);
      const prev = idx === 0 ? { x: WORLD.runway.x, z: WORLD.runway.z } : CHECKPOINT_RINGS[idx - 1];
      let tx = ring.x - prev.x, tz = ring.z - prev.z;
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const rx = -tz, rz = tx; // ring's horizontal axis, square to the line of flight
      const segments = 44, pts = [];
      for (let i = 0; i <= segments; i++) {
        const a = i / segments * Math.PI * 2;
        const px = ring.x + rx * Math.cos(a) * radius;
        const py = ring.y + Math.sin(a) * radius;
        const pz = ring.z + rz * Math.cos(a) * radius;
        pts.push(this.project(px, py, pz));
      }
      if (pts.some(p => !p)) return;
      if (isCurrent) { // beacon pillar + inner glow disc
        const ground = this.project(ring.x, Math.max(terrainHeight(ring.x, ring.z), 4), ring.z);
        if (ground) {
          const grad = ctx.createLinearGradient(center.x, center.y, ground.x, ground.y);
          grad.addColorStop(0, 'rgba(255,205,92,0.30)');
          grad.addColorStop(1, 'rgba(255,205,92,0)');
          ctx.fillStyle = grad;
          const w = clamp(9000 / center.z, 3, 30);
          ctx.beginPath();
          ctx.moveTo(center.x - w, center.y); ctx.lineTo(center.x + w, center.y);
          ctx.lineTo(ground.x + w * 1.8, ground.y); ctx.lineTo(ground.x - w * 1.8, ground.y);
          ctx.closePath(); ctx.fill();
        }
        ctx.beginPath();
        pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
        ctx.closePath();
        ctx.fillStyle = 'rgba(255,214,120,0.13)';
        ctx.fill();
      }
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
      ctx.closePath();
      ctx.lineWidth = clamp((isCurrent ? 620 : 300) / center.z, 1.4, isCurrent ? 13 : 6);
      ctx.strokeStyle = passed ? (mission.stage === 'rings' ? 'rgba(126,255,170,0.6)' : 'rgba(126,255,170,0.16)')
        : isCurrent ? 'rgba(255,205,92,0.98)' : 'rgba(150,225,255,0.30)';
      ctx.shadowColor = isCurrent ? 'rgba(255,170,60,0.95)' : 'transparent';
      ctx.shadowBlur = isCurrent ? 26 : 0;
      ctx.stroke();
      ctx.shadowBlur = 0;
      if (isCurrent) { // lanterns strung around the current ring
        for (let i = 0; i < 10; i++) {
          const p = pts[Math.floor(i * segments / 10)];
          const r = clamp(340 / center.z, 1.6, 7);
          ctx.fillStyle = '#ffe9b0';
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,240,200,0.96)';
        ctx.font = `bold ${clamp(7600 / center.z, 10, 30)}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillText(String(idx + 1), center.x, center.y - clamp(34000 / center.z, 16, 92));
      }
    });
  }

  planeBasis(plane) {
    const { heading, pitch, roll } = plane;
    const fwd = [Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), -Math.cos(heading) * Math.cos(pitch)];
    let r0 = [-fwd[2], 0, fwd[0]];
    const rl = Math.hypot(r0[0], r0[2]) || 1; r0 = [r0[0] / rl, 0, r0[2] / rl];
    const u0 = [r0[1] * fwd[2] - r0[2] * fwd[1], r0[2] * fwd[0] - r0[0] * fwd[2], r0[0] * fwd[1] - r0[1] * fwd[0]];
    const cr = Math.cos(roll), sr = Math.sin(roll);
    return {
      fwd,
      right: [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, r0[2] * cr - u0[2] * sr],
      up: [r0[0] * sr + u0[0] * cr, r0[1] * sr + u0[1] * cr, r0[2] * sr + u0[2] * cr],
    };
  }

  drawAircraft(plane, time) {
    const ctx = this.ctx;
    // soft shadow on the ground below
    const groundY = Math.max(terrainHeight(plane.pos.x, plane.pos.z), 3);
    const shadow = this.project(plane.pos.x + 14, groundY + 0.6, plane.pos.z + 8);
    if (shadow && plane.pos.y - groundY < 340) {
      const r = clamp(5200 / shadow.z, 4, 90) * clamp(1 - (plane.pos.y - groundY) / 420, 0.25, 1);
      ctx.fillStyle = 'rgba(24,14,44,0.34)';
      ctx.beginPath(); ctx.ellipse(shadow.x, shadow.y, r, r * 0.34, 0.3, 0, 6.29); ctx.fill();
    }
    const basis = this.planeBasis(plane);
    const local = (x, y, z) => this.project(
      plane.pos.x + basis.right[0] * x + basis.up[0] * y - basis.fwd[0] * z,
      plane.pos.y + basis.right[1] * x + basis.up[1] * y - basis.fwd[1] * z,
      plane.pos.z + basis.right[2] * x + basis.up[2] * y - basis.fwd[2] * z);
    // local axes: x = right wing, y = up, z = toward tail (nose at z = -7)
    const cream = '#f6e3c2', red = '#c63d4e', teal = '#1f6f78', dark = '#3a2c4a';
    const faces = [
      { pts: [[-1.7, 0.5, -7.2], [1.7, 0.5, -7.2], [2.2, 1.8, -1.2], [-2.2, 1.8, -1.2]], fill: cream },
      { pts: [[-2.2, 1.8, -1.2], [2.2, 1.8, -1.2], [1.2, 2.0, 6.2], [-1.2, 2.0, 6.2]], fill: '#eed3ac' },
      { pts: [[-2.2, -0.9, -1.2], [-1.7, 0.5, -7.2], [-2.2, 1.8, -1.2]], fill: teal },
      { pts: [[2.2, -0.9, -1.2], [2.2, 1.8, -1.2], [1.7, 0.5, -7.2]], fill: '#18565e' },
      { pts: [[-2.2, -0.9, -1.2], [2.2, -0.9, -1.2], [1.2, 0.3, 6.2], [-1.2, 0.3, 6.2]], fill: '#d9b98c' },
      { pts: [[-2.2, 1.8, -1.2], [-1.2, 2.0, 6.2], [-1.2, 0.3, 6.2], [-2.2, -0.9, -1.2]], fill: '#e8cda2' },
      { pts: [[2.2, 1.8, -1.2], [2.2, -0.9, -1.2], [1.2, 0.3, 6.2], [1.2, 2.0, 6.2]], fill: '#dcbd8f' },
      { pts: [[-10.2, 1.9, -0.7], [-2.0, 1.6, -1.5], [2.0, 1.6, -1.5], [10.2, 1.9, -0.7], [10.2, 1.9, 2.5], [-10.2, 1.9, 2.5]], fill: cream },
      { pts: [[-10.2, 1.9, -0.7], [-10.2, 1.9, 2.5], [-8.0, 1.84, 2.5], [-8.0, 1.84, -0.75]], fill: red },
      { pts: [[10.2, 1.9, -0.7], [8.0, 1.84, -0.75], [8.0, 1.84, 2.5], [10.2, 1.9, 2.5]], fill: red },
      { pts: [[-8.0, 1.86, -0.72], [8.0, 1.86, -0.72], [8.0, 1.86, 0.1], [-8.0, 1.86, 0.1]], fill: teal },
      { pts: [[-8.0, 1.86, 1.9], [8.0, 1.86, 1.9], [8.0, 1.86, 2.5], [-8.0, 1.86, 2.5]], fill: red },
      { pts: [[-4.6, 1.95, 5.1], [4.6, 1.95, 5.1], [4.6, 1.95, 7.2], [-4.6, 1.95, 7.2]], fill: red },
      { pts: [[-0.38, 1.9, 4.4], [-0.38, 5.5, 6.3], [-0.38, 1.9, 7.2]], fill: teal },
      { pts: [[0.38, 1.9, 4.4], [0.38, 1.9, 7.2], [0.38, 5.5, 6.3]], fill: '#2a8894' },
      { pts: [[-0.4, 5.5, 6.3], [0.4, 5.5, 6.3], [0.4, 4.55, 6.62], [-0.4, 4.55, 6.62]], fill: red },
      { pts: [[-1.45, 1.8, -3.0], [1.45, 1.8, -3.0], [1.15, 3.3, -0.5], [-1.15, 3.3, -0.5]], fill: 'rgba(140,220,255,0.85)' },
      { pts: [[-1.15, 3.3, -0.5], [1.15, 3.3, -0.5], [0.9, 2.1, 2.0], [-0.9, 2.1, 2.0]], fill: 'rgba(110,190,240,0.72)' },
    ];
    const projectedFaces = faces.map(face => {
      const pts = face.pts.map(p => local(p[0], p[1], p[2]));
      const depth = pts.every(Boolean) ? pts.reduce((s, p) => s + p.z, 0) / pts.length : -1;
      return { pts, fill: face.fill, depth };
    }).filter(f => f.depth > 0).sort((a, b) => b.depth - a.depth);
    for (const face of projectedFaces) this.polygon(face.pts, face.fill, 'rgba(58,32,52,0.35)');
    // struts + landing gear
    ctx.strokeStyle = 'rgba(58,44,74,0.75)'; ctx.lineWidth = 1.7;
    for (const [x1, y1, z1, x2, y2, z2] of [
      [-1.6, -0.5, -0.6, -6.5, 0.9, 1.2], [1.6, -0.5, -0.6, 6.5, 0.9, 1.2],
      [-1.2, -0.7, -1.6, -2.1, -2.5, -1.4], [1.2, -0.7, -1.6, 2.1, -2.5, -1.4],
    ]) {
      const a = local(x1, y1, z1), b = local(x2, y2, z2);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    for (const side of [-1, 1]) {
      const wheel = local(side * 2.1, -2.7, -1.4);
      if (wheel) {
        ctx.fillStyle = '#241a30';
        ctx.beginPath(); ctx.arc(wheel.x, wheel.y, clamp(900 / wheel.z, 2, 13), 0, 6.29); ctx.fill();
        ctx.fillStyle = cream;
        ctx.beginPath(); ctx.arc(wheel.x, wheel.y, clamp(380 / wheel.z, 1, 5.5), 0, 6.29); ctx.fill();
      }
    }
    // spinning propeller: translucent disc + blurred blades
    const propCenter = local(0, 0.55, -6.9);
    if (propCenter) {
      const r = clamp(2050 / propCenter.z, 5, 82);
      ctx.fillStyle = 'rgba(240,220,190,0.20)';
      ctx.beginPath(); ctx.ellipse(propCenter.x, propCenter.y, r * 0.94, r, plane.roll * 0.6, 0, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(70,44,40,0.42)';
      ctx.lineWidth = clamp(190 / propCenter.z, 1.2, 4.5);
      for (let i = 0; i < 2; i++) {
        const a = plane.propAngle + i * Math.PI;
        ctx.beginPath();
        ctx.moveTo(propCenter.x - Math.cos(a) * r * 0.92, propCenter.y - Math.sin(a) * r * 0.92);
        ctx.lineTo(propCenter.x + Math.cos(a) * r * 0.92, propCenter.y + Math.sin(a) * r * 0.92);
        ctx.stroke();
      }
      ctx.fillStyle = red;
      ctx.beginPath(); ctx.arc(propCenter.x, propCenter.y, clamp(420 / propCenter.z, 2, 10), 0, 6.29); ctx.fill();
    }
    // navigation lights + glowing lantern cargo under the belly
    const blink = Math.sin(time * 6) > 0.55;
    for (const [x, color] of [[-10.2, '#ff4d5e'], [10.2, '#4dff88']]) {
      const p = local(x, 1.8, 1.2);
      if (p) {
        ctx.fillStyle = color;
        ctx.shadowColor = color; ctx.shadowBlur = blink ? 18 : 7;
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(300 / p.z, 1.8, 6), 0, 6.29); ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
    if (plane.cargo > 0) {
      const lantern = local(0, -1.9, 1.6);
      if (lantern) {
        const r = clamp(950 / lantern.z, 3, 22);
        const glow = ctx.createRadialGradient(lantern.x, lantern.y, 0, lantern.x, lantern.y, r * 3.4);
        glow.addColorStop(0, 'rgba(255,214,120,0.95)');
        glow.addColorStop(0.35, 'rgba(255,160,70,0.45)');
        glow.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(lantern.x, lantern.y, r * 3.4, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#ffdf9e';
        ctx.beginPath(); ctx.ellipse(lantern.x, lantern.y, r * 0.62, r * 0.8, 0, 0, 6.29); ctx.fill();
        ctx.strokeStyle = 'rgba(150,80,40,0.8)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(lantern.x, lantern.y, r * 0.62, r * 0.8, 0, 0, 6.29); ctx.stroke();
      }
    }
  }

  drawCloudsAndBirds(clouds, birds, time) {
    const ctx = this.ctx;
    const sorted = clouds.map(c => ({ c, p: this.project(c.x, c.y, c.z) }))
      .filter(o => o.p && o.p.z > 340 && o.p.z < 5200).sort((a, b) => b.p.z - a.p.z);
    for (const { c, p } of sorted) {
      const scale = this.focal / p.z;
      for (let i = 0; i < c.puffs; i++) {
        const ox = Math.sin(c.seed + i * 2.4) * c.r * 0.55;
        const oy = Math.cos(c.seed * 2 + i * 1.7) * c.r * 0.13;
        const puff = this.project(c.x + ox, c.y + oy, c.z + Math.cos(c.seed + i) * 30);
        if (!puff) continue;
        const r = c.r * (0.42 + (i % 3) * 0.14) * scale;
        const grad = ctx.createRadialGradient(puff.x, puff.y - r * 0.3, r * 0.1, puff.x, puff.y, r);
        grad.addColorStop(0, 'rgba(255,196,168,0.40)');
        grad.addColorStop(0.6, 'rgba(196,120,150,0.24)');
        grad.addColorStop(1, 'rgba(120,80,140,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.ellipse(puff.x, puff.y, r * 1.5, r * 0.52, 0, 0, 6.29); ctx.fill();
      }
    }
    ctx.strokeStyle = 'rgba(40,26,58,0.85)';
    ctx.lineWidth = 2;
    for (const bird of birds) {
      const a = time * bird.speed + bird.phase;
      const p = this.project(bird.cx + Math.cos(a) * bird.r, bird.h + Math.sin(time + bird.phase) * 8, bird.cz + Math.sin(a) * bird.r);
      if (!p || p.z > 1600) continue;
      const s = clamp(700 / p.z, 2, 11);
      const flap = Math.sin(time * 9 + bird.phase * 7) * s * 0.55;
      ctx.beginPath();
      ctx.moveTo(p.x - s, p.y - flap);
      ctx.quadraticCurveTo(p.x, p.y + s * 0.3, p.x + s, p.y - flap);
      ctx.stroke();
    }
  }

  drawParticlesAndLanterns(particles, lanterns, time) {
    const ctx = this.ctx;
    for (const particle of particles) {
      const p = this.project(particle.x, particle.y, particle.z);
      if (!p) continue;
      const r = clamp(particle.size * 420 / p.z, 0.8, 16);
      ctx.fillStyle = `rgba(${particle.color},${clamp(particle.life, 0, 1) * 0.42})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.29); ctx.fill();
    }
    for (const lantern of lanterns) {
      const p = this.project(lantern.x, lantern.y, lantern.z);
      if (!p) continue;
      const r = clamp(1100 / p.z, 2.5, 20);
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.6);
      glow.addColorStop(0, 'rgba(255,222,140,0.95)');
      glow.addColorStop(1, 'rgba(255,150,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 3.6, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffe6ae';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.6, r * 0.78, Math.sin(time * 2 + lantern.sway) * 0.18, 0, 6.29); ctx.fill();
    }
  }

  renderScene(state) {
    const { plane, mission, camera, time } = state;
    this.setCamera(camera);
    this.drawSky(time);
    this.drawTerrain();
    this.drawWater(time);
    this.drawRunway(time);
    this.drawForest(state.trees);
    this.drawCity(state.buildings, time);
    this.drawCloudsAndBirds(state.clouds, state.birds, time);
    this.drawRings(mission, time);
    this.drawParticlesAndLanterns(state.particles, state.lanterns, time);
    if (camera.mode !== 'cockpit') this.drawAircraft(plane, time);
  }
}
