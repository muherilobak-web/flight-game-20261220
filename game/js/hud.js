// hud.js — lit instrument panel, compass tape, tapes, minimap, title and end screens
import { clamp, lerp } from './aircraft.js';
import { WORLD, riverCenterX, CHECKPOINT_RINGS } from './world.js';

const INK = '#ffeecb';
const AMBER = '#ffb35c';
const PANEL = 'rgba(24,16,44,0.88)';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawGauge(ctx, cx, cy, r, label, valueText, fraction, danger = false) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29);
  ctx.fillStyle = '#191233'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = danger ? '#ff5d5d' : '#c98f4e'; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, 6.29);
  ctx.strokeStyle = 'rgba(255,196,110,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.strokeStyle = i >= 8 ? '#ff8a6a' : INK;
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.3;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    ctx.lineTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
    ctx.stroke();
  }
  const needleA = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = danger ? '#ff5d5d' : AMBER;
  ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,170,80,0.9)'; ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(needleA) * 8, cy - Math.sin(needleA) * 8);
  ctx.lineTo(cx + Math.cos(needleA) * (r - 13), cy + Math.sin(needleA) * (r - 13));
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#2c1e52';
  ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, 6.29); ctx.fill();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(valueText, cx, cy + r * 0.50);
  ctx.font = '10px Georgia, serif';
  ctx.fillStyle = 'rgba(255,220,170,0.85)';
  ctx.fillText(label, cx, cy + r * 0.50 + 13);
  ctx.restore();
}

export function drawArtificialHorizon(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const offset = clamp(pitch * 90, -r, r);
  ctx.fillStyle = '#3d5a96';
  ctx.fillRect(-r * 1.6, -r * 1.6 + offset, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a34';
  ctx.fillRect(-r * 1.6, offset, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(-r * 1.6, offset - 1.6, r * 3.2, 3.2);
  ctx.strokeStyle = 'rgba(255,238,203,0.8)';
  ctx.lineWidth = 1.4;
  for (const dy of [-28, -14, 14, 28]) {
    ctx.beginPath(); ctx.moveTo(-16, offset + dy); ctx.lineTo(16, offset + dy); ctx.stroke();
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29);
  ctx.lineWidth = 3; ctx.strokeStyle = '#c98f4e'; ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(255,170,80,0.9)'; ctx.shadowBlur = 6;
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 10, cy); ctx.lineTo(cx, cy + 7);
  ctx.lineTo(cx + 10, cy); ctx.lineTo(cx + 30, cy);
  ctx.stroke();
  ctx.restore();
}

export function drawCompassTape(ctx, W, headingDeg) {
  const cx = W / 2, y = 26, w = 356;
  ctx.save();
  roundRect(ctx, cx - w / 2, y - 18, w, 44, 10);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,92,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath(); ctx.rect(cx - w / 2 + 6, y - 18, w - 12, 44); ctx.clip();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(headingDeg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (d - (headingDeg % 5)) * 3.1;
    if (deg % 45 === 0) {
      ctx.fillStyle = deg === 0 ? '#ff8a6a' : INK;
      ctx.font = 'bold 17px Georgia, serif';
      ctx.fillText(names[deg], x, y + 8);
    } else if (deg % 30 === 0) {
      ctx.fillStyle = 'rgba(255,238,203,0.85)';
      ctx.font = '12px Georgia, serif';
      ctx.fillText(String(deg / 10), x, y + 8);
    }
    ctx.strokeStyle = 'rgba(255,220,170,0.65)';
    ctx.beginPath(); ctx.moveTo(x, y + 14); ctx.lineTo(x, y + (deg % 15 === 0 ? 22 : 18)); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 8, y - 20); ctx.lineTo(cx + 8, y - 20); ctx.lineTo(cx, y - 9);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.fillText(`${String(headingDeg).padStart(3, '0')}°`, cx, y + 42);
}

export function drawSideTape(ctx, x, y, h, label, value, unit, fraction, danger) {
  ctx.save();
  roundRect(ctx, x - 38, y - 14, 76, h + 58, 12);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = danger ? '#ff5d5d' : 'rgba(255,179,92,0.7)';
  ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = 'rgba(255,220,170,0.9)';
  ctx.font = '11px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText(label, x, y + 4);
  ctx.fillStyle = danger ? '#ff8a6a' : INK;
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText(value, x, y + 32);
  ctx.font = '11px Georgia, serif';
  ctx.fillStyle = 'rgba(255,220,170,0.85)';
  ctx.fillText(unit, x, y + 48);
  const barY = y + 60, barH = h - 40;
  ctx.fillStyle = 'rgba(255,238,203,0.16)';
  roundRect(ctx, x - 9, barY, 18, barH, 8); ctx.fill();
  const fillH = clamp(fraction, 0, 1) * barH;
  const grad = ctx.createLinearGradient(0, barY + barH, 0, barY);
  grad.addColorStop(0, '#e0654f'); grad.addColorStop(0.55, AMBER); grad.addColorStop(1, '#ffe9b0');
  ctx.fillStyle = grad;
  roundRect(ctx, x - 9, barY + barH - fillH, 18, Math.max(fillH, 4), 8); ctx.fill();
  ctx.restore();
}

export function drawMinimap(ctx, plane, mission, x, y, size) {
  ctx.save();
  roundRect(ctx, x, y, size, size, 14);
  ctx.fillStyle = 'rgba(22,16,46,0.86)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,92,0.8)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); roundRect(ctx, x + 3, y + 3, size - 6, size - 6, 11); ctx.clip();
  const mapX = wx => x + (wx + 2200) / 4400 * size;
  const mapY = wz => y + (wz + 2200) / 4400 * size;
  ctx.fillStyle = '#27406e';
  ctx.fillRect(x, y, ( -980 + 2200) / 4400 * size, size); // sea
  ctx.strokeStyle = '#4d7fc4'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let z = -2200; z <= 2200; z += 140) {
    const px = mapX(riverCenterX(z)), py = mapY(z);
    z === -2200 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,196,110,0.95)';
  for (let i = 0; i < 26; i++) {
    const a = i * 2.399, r = 4 + (i % 7) * 3.4;
    ctx.fillRect(mapX(-120) + Math.cos(a) * r, mapY(-260) + Math.sin(a) * r, 2.4, 2.4);
  }
  ctx.fillStyle = '#f6e3c2';
  ctx.fillRect(mapX(WORLD.runway.x) - 2, mapY(WORLD.runway.z) - 11, 4, 22);
  CHECKPOINT_RINGS.forEach((ring, i) => {
    const isCurrent = mission.stage === 'rings' && i === mission.ringIndex;
    ctx.strokeStyle = mission.ringsPassed[i] ? '#7effaa' : isCurrent ? '#ffd35c' : 'rgba(150,225,255,0.75)';
    ctx.lineWidth = isCurrent ? 2.8 : 1.6;
    ctx.beginPath(); ctx.arc(mapX(ring.x), mapY(ring.z), isCurrent ? 7 : 5, 0, 6.29); ctx.stroke();
  });
  const px = mapX(plane.pos.x), py = mapY(plane.pos.z);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(plane.heading);
  ctx.fillStyle = '#fff3c4';
  ctx.shadowColor = 'rgba(255,180,80,0.95)'; ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,220,170,0.9)';
  ctx.font = '10px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('DUSK VALLEY', x + size / 2, y + size + 15);
}

export function drawInstrumentPanel(ctx, W, H, plane, mission, muted) {
  const panelH = 128, y = H - panelH;
  ctx.save();
  const grad = ctx.createLinearGradient(0, y, 0, H);
  grad.addColorStop(0, 'rgba(30,20,56,0.92)');
  grad.addColorStop(1, 'rgba(16,10,36,0.97)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(90, H); ctx.lineTo(150, y + 12);
  ctx.quadraticCurveTo(W / 2, y - 26, W - 150, y + 12);
  ctx.lineTo(W - 90, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,92,0.85)'; ctx.lineWidth = 2; ctx.stroke();
  const cy = y + 56, r = 44;
  drawGauge(ctx, W / 2 - 330, cy, r, 'AIRSPEED KT', String(plane.speedKnots), plane.speedKnots / 220, plane.stalled);
  drawGauge(ctx, W / 2 - 208, cy, r, 'ALTITUDE FT', String(plane.altitudeFeet), plane.altitudeFeet / 3200);
  drawArtificialHorizon(ctx, W / 2 - 72, cy, r + 3, plane.pitch, plane.roll);
  drawGauge(ctx, W / 2 + 64, cy, r, 'HEADING', `${String(plane.headingDegrees).padStart(3, '0')}°`, plane.headingDegrees / 360);
  const vsi = Math.round(plane.verticalSpeed * 196.85);
  drawGauge(ctx, W / 2 + 186, cy, r, 'VERT FT/MIN', String(vsi), 0.5 + clamp(vsi / 4000, -0.5, 0.5), vsi < -1400);
  // throttle + fuel + health + cargo stack
  const bx = W / 2 + 268, bw = 190;
  const bars = [
    ['THROTTLE', plane.throttle, '#ffb35c', `${Math.round(plane.throttle * 100)}%`],
    ['FUEL', plane.fuel / 100, plane.fuel < 22 ? '#ff5d5d' : '#7effaa', `${Math.round(plane.fuel)}%`],
    ['HULL', plane.health / 100, plane.health < 40 ? '#ff5d5d' : '#8ad8ff', `${Math.round(plane.health)}%`],
  ];
  bars.forEach(([label, frac, color, text], i) => {
    const by = y + 26 + i * 27;
    ctx.fillStyle = 'rgba(255,220,170,0.92)';
    ctx.font = '11px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText(label, bx, by + 4);
    ctx.fillStyle = 'rgba(255,238,203,0.15)';
    roundRect(ctx, bx + 74, by - 8, bw - 118, 13, 6); ctx.fill();
    ctx.fillStyle = color;
    ctx.shadowColor = color; ctx.shadowBlur = 6;
    roundRect(ctx, bx + 74, by - 8, Math.max(4, (bw - 118) * clamp(frac, 0, 1)), 13, 6); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = INK; ctx.font = 'bold 12px Georgia, serif';
    ctx.fillText(text, bx + bw - 36, by + 4);
  });
  ctx.fillStyle = 'rgba(255,220,170,0.92)';
  ctx.font = '12px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('LANTERNS', bx, y + 26 + 3 * 27 + 4);
  for (let i = 0; i < 6; i++) {
    const lx = bx + 84 + i * 17, ly = y + 26 + 3 * 27;
    ctx.fillStyle = i < plane.cargo ? '#ffd98a' : 'rgba(255,238,203,0.18)';
    ctx.shadowColor = 'rgba(255,180,80,0.95)';
    ctx.shadowBlur = i < plane.cargo ? 9 : 0;
    ctx.beginPath(); ctx.ellipse(lx, ly, 5.5, 7.5, 0, 0, 6.29); ctx.fill();
  }
  ctx.shadowBlur = 0;
  if (plane.stalled) {
    ctx.fillStyle = Math.sin(performance.now() / 130) > 0 ? '#ff5d5d' : '#ffb0a0';
    ctx.font = 'bold 21px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('STALL', W / 2 - 72, y - 8);
  }
  if (muted) {
    ctx.fillStyle = 'rgba(255,220,170,0.8)';
    ctx.font = '12px Georgia, serif'; ctx.textAlign = 'right';
    ctx.fillText('MUTED (M)', W - 116, y + 24);
  }
  ctx.restore();
}

export function drawObjectiveBanner(ctx, W, plane, mission) {
  ctx.save();
  const text = mission.objective;
  ctx.font = 'bold 18px Georgia, serif';
  const w = Math.min(438, Math.max(400, ctx.measureText(text).width + 158));
  roundRect(ctx, 22, 20, w, 66, 14);
  ctx.fillStyle = PANEL; ctx.fill();
  ctx.strokeStyle = 'rgba(255,179,92,0.85)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = '11px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('EVENING SORTIE', 42, 42);
  ctx.fillStyle = INK;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(text, 42, 68);
  const dist = Math.round(mission.distanceToTarget(plane));
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(`${dist} m`, 22 + w - 20, 52);
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = 'rgba(255,220,170,0.9)';
  ctx.fillText(`SCORE ${mission.score}   ${mission.clockText()}`, 22 + w - 20, 72);
  if (mission.elapsed < mission.messageUntil && mission.message) {
    ctx.font = 'italic 18px Georgia, serif';
    const mw = ctx.measureText(mission.message).width + 52;
    roundRect(ctx, W / 2 - mw / 2, 104, mw, 40, 20);
    ctx.fillStyle = 'rgba(24,16,44,0.82)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,140,0.6)'; ctx.stroke();
    ctx.fillStyle = '#ffe9c0'; ctx.textAlign = 'center';
    ctx.fillText(mission.message, W / 2, 130);
  }
  ctx.restore();
}

export function drawTargetArrow(ctx, W, H, plane, mission, renderer) {
  if (mission.stage === 'rings') return;
  const target = mission.targetPoint(plane);
  const p = renderer.project(target.x, target.y, target.z);
  ctx.save();
  if (p && p.x > 70 && p.x < W - 70 && p.y > 90 && p.y < H - 180) {
    ctx.strokeStyle = 'rgba(255,211,92,0.95)';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255,170,60,0.9)'; ctx.shadowBlur = 9;
    const r = 26 + Math.sin(performance.now() / 240) * 4;
    for (const [dx, dy, a] of [[-1, -1, 0], [1, -1, 1], [1, 1, 2], [-1, 1, 3]]) {
      ctx.beginPath();
      ctx.moveTo(p.x + dx * r, p.y + dy * r - dy * 13);
      ctx.lineTo(p.x + dx * r, p.y + dy * r);
      ctx.lineTo(p.x + dx * r - dx * 13, p.y + dy * r);
      ctx.stroke();
    }
  } else {
    const bearing = Math.atan2(target.x - plane.pos.x, -(target.z - plane.pos.z));
    let rel = bearing - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const cx = W / 2 + Math.sin(rel) * 300;
    const cy = 190 - Math.cos(rel) * 26;
    ctx.translate(cx, cy);
    ctx.rotate(rel);
    ctx.fillStyle = '#ffd35c';
    ctx.shadowColor = 'rgba(255,170,60,0.95)'; ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(0, -24); ctx.lineTo(15, 12); ctx.lineTo(0, 4); ctx.lineTo(-15, 12);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawCockpitFrame(ctx, W, H, plane, time) {
  ctx.save();
  // nose and cowling
  const grad = ctx.createLinearGradient(0, H - 300, 0, H - 110);
  grad.addColorStop(0, '#a83a48'); grad.addColorStop(1, '#6e2434');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 175, H - 112);
  ctx.quadraticCurveTo(W / 2 - 74, H - 232, W / 2, H - 244);
  ctx.quadraticCurveTo(W / 2 + 74, H - 232, W / 2 + 175, H - 112);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,160,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  // propeller blur over the nose: a translucent disc with several faint,
  // wide blade ghosts trailing the real blade, so it reads as motion
  const propGrad = ctx.createRadialGradient(W / 2, H - 238, 12, W / 2, H - 238, 172);
  propGrad.addColorStop(0, 'rgba(245,225,195,0.05)');
  propGrad.addColorStop(0.72, 'rgba(245,225,195,0.13)');
  propGrad.addColorStop(0.94, 'rgba(245,225,195,0.22)');
  propGrad.addColorStop(1, 'rgba(245,225,195,0)');
  ctx.fillStyle = propGrad;
  ctx.beginPath(); ctx.ellipse(W / 2, H - 238, 172, 99, 0, 0, 6.29); ctx.fill();
  ctx.lineCap = 'round';
  for (let ghost = 4; ghost >= 0; ghost--) {
    const a = plane.propAngle - ghost * 0.42;
    ctx.strokeStyle = `rgba(80,50,44,${0.30 - ghost * 0.055})`;
    ctx.lineWidth = 15 - ghost * 1.6;
    ctx.beginPath();
    ctx.moveTo(W / 2 - Math.cos(a) * 158, H - 238 - Math.sin(a) * 90);
    ctx.lineTo(W / 2 + Math.cos(a) * 158, H - 238 + Math.sin(a) * 90);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(245,225,195,0.28)'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.ellipse(W / 2, H - 238, 166, 95, 0, 0, 6.29); ctx.stroke();
  // canopy frame: heavy side pillars and centre post with a warm inner trim
  ctx.lineCap = 'round';
  const pillar = (side) => {
    ctx.beginPath();
    ctx.moveTo(W / 2 + side * (W / 2 - 30), H - 104);
    ctx.quadraticCurveTo(W / 2 + side * (W / 2 - 64), 54, W / 2 + side * 252, 22);
  };
  ctx.strokeStyle = 'rgba(34,22,54,0.96)';
  ctx.lineWidth = 34;
  pillar(-1); ctx.stroke();
  pillar(1); ctx.stroke();
  ctx.lineWidth = 24;
  ctx.beginPath(); ctx.moveTo(W / 2, 20); ctx.lineTo(W / 2, 100); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,190,120,0.5)';
  ctx.lineWidth = 3;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(W / 2 + side * (W / 2 - 48), H - 104);
    ctx.quadraticCurveTo(W / 2 + side * (W / 2 - 80), 58, W / 2 + side * 244, 34);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(W / 2 - 13, 22); ctx.lineTo(W / 2 - 13, 98); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W / 2 + 13, 22); ctx.lineTo(W / 2 + 13, 98); ctx.stroke();
  // gunsight-style lantern reticle
  ctx.strokeStyle = 'rgba(255,220,150,0.9)'; ctx.lineWidth = 2;
  ctx.shadowColor = 'rgba(255,180,80,0.9)'; ctx.shadowBlur = 8;
  ctx.beginPath(); ctx.arc(W / 2, H / 2 - 30, 30, 0, 6.29); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 46, H / 2 - 30); ctx.lineTo(W / 2 - 16, H / 2 - 30);
  ctx.moveTo(W / 2 + 16, H / 2 - 30); ctx.lineTo(W / 2 + 46, H / 2 - 30);
  ctx.moveTo(W / 2, H / 2 - 76); ctx.lineTo(W / 2, H / 2 - 46);
  ctx.stroke();
  ctx.restore();
}

export function drawTitleScreen(ctx, W, H, time) {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(16,10,40,0.30)');
  grad.addColorStop(0.62, 'rgba(16,10,40,0.08)');
  grad.addColorStop(1, 'rgba(16,10,40,0.66)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(255,150,70,0.85)'; ctx.shadowBlur = 26;
  ctx.fillStyle = '#fff0cd';
  ctx.font = 'bold 76px Georgia, serif';
  ctx.fillText('LANTERN COURIER', W / 2, 128);
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'italic 34px Georgia, serif';
  ctx.fillText('— Dusk Run —', W / 2, 176);
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(255,240,214,0.96)';
  ctx.font = '20px Georgia, serif';
  ctx.fillText('Fly the last light of the day through seven golden rings,', W / 2, 222);
  ctx.fillText('drop your lanterns over the village, and land before dark.', W / 2, 250);
  const pulse = 0.72 + 0.28 * Math.sin(time * 3);
  roundRect(ctx, W / 2 - 230, 292, 460, 58, 29);
  ctx.fillStyle = `rgba(198,61,78,${0.88 * pulse + 0.12})`; ctx.fill();
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#fff6dd';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('PRESS ENTER OR CLICK TO FLY', W / 2, 330);
  const controls = [
    'W / S or ↑ ↓ — pitch        A / D or ← → — bank & turn',
    'Shift / Ctrl or mouse wheel — throttle        Space — drop lantern',
    'C — chase / cockpit camera        P — pause        M — mute        R — restart',
    'Drag mouse — look around        Mind the stall, the fuel, and the hills.',
  ];
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = 'rgba(255,238,203,0.94)';
  controls.forEach((line, i) => ctx.fillText(line, W / 2, 402 + i * 30));
  ctx.restore();
}

export function drawEndScreen(ctx, W, H, plane, mission) {
  ctx.save();
  ctx.fillStyle = 'rgba(14,9,36,0.62)';
  ctx.fillRect(0, 0, W, H);
  const won = mission.stage === 'done';
  roundRect(ctx, W / 2 - 330, 150, 660, 360, 26);
  ctx.fillStyle = 'rgba(28,19,56,0.95)'; ctx.fill();
  ctx.strokeStyle = '#ffb35c'; ctx.lineWidth = 2.6; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffe9b0' : '#ff9a8a';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(won ? 'HOME BEFORE DARK' : 'THE LIGHT WENT OUT', W / 2, 232);
  if (won) {
    const stars = mission.starRating(plane);
    ctx.font = '58px Georgia, serif';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < stars ? '#ffd35c' : 'rgba(255,238,203,0.22)';
      ctx.shadowColor = 'rgba(255,190,80,0.95)';
      ctx.shadowBlur = i < stars ? 18 : 0;
      ctx.fillText('★', W / 2 + (i - 1) * 84, 312);
    }
    ctx.shadowBlur = 0;
  }
  ctx.fillStyle = INK;
  ctx.font = '23px Georgia, serif';
  ctx.fillText(`Score ${mission.score}    ·    Time ${mission.clockText()}    ·    Rings ${mission.ringsPassed.filter(Boolean).length}/7`, W / 2, 372);
  ctx.font = '20px Georgia, serif';
  ctx.fillStyle = 'rgba(255,238,203,0.9)';
  ctx.fillText(`Lanterns delivered ${mission.lanternsDelivered}    ·    Hull ${Math.round(plane.health)}%    ·    Fuel ${Math.round(plane.fuel)}%`, W / 2, 408);
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('PRESS R OR ENTER TO FLY AGAIN', W / 2, 466);
  ctx.restore();
}

export function drawPauseScreen(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(14,9,36,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9b0';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, H / 2 - 16);
  ctx.fillStyle = INK;
  ctx.font = '21px Georgia, serif';
  ctx.fillText('P to resume · R to restart · M to mute', W / 2, H / 2 + 34);
  ctx.restore();
}

export function drawFlightHud(ctx, W, H, plane, mission, renderer, muted) {
  drawObjectiveBanner(ctx, W, plane, mission);
  drawCompassTape(ctx, W, plane.headingDegrees);
  drawSideTape(ctx, 64, 210, 250, 'SPEED', String(plane.speedKnots), 'KNOTS', plane.speedKnots / 220, plane.stalled);
  drawSideTape(ctx, W - 64, 210, 250, 'ALTITUDE', String(plane.altitudeFeet), 'FEET', plane.altitudeFeet / 3200, false);
  drawMinimap(ctx, plane, mission, W - 288, 96, 166);
  drawTargetArrow(ctx, W, H, plane, mission, renderer);
  drawInstrumentPanel(ctx, W, H, plane, mission, muted);
}
