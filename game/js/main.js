// main.js — Lantern Courier: Dusk Run game loop, input, cameras, demo autopilot
import { LanternPlane, clamp, lerp } from './aircraft.js';
import { DuskSortie } from './mission.js';
import { DuskRenderer } from './render.js';
import { DuskAudio } from './audio.js';
import { buildCity, buildForest, buildClouds, buildBirds, terrainHeight } from './world.js';
import {
  drawFlightHud, drawTitleScreen, drawEndScreen, drawPauseScreen, drawCockpitFrame,
} from './hud.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const renderer = new DuskRenderer(canvas);
const plane = new LanternPlane();
const mission = new DuskSortie();
const audio = new DuskAudio();
const buildings = buildCity();
const trees = buildForest();
const clouds = buildClouds();
const birds = buildBirds();

let gameState = 'title'; // title | playing | paused | ended
let cameraMode = 'chase';
let time = 0;
let particles = [];
let lanterns = [];
let lookYaw = 0, lookPitch = 0;
let cameraYaw = 0, cameraPitch = 0, cameraRoll = 0;
let cameraPos = { x: 620, y: 60, z: 1240 };
let idleSeconds = 0;
const keys = new Set();
const shotMode = new URLSearchParams(location.search).get('shot');

function resetSortie() {
  plane.reset();
  mission.reset();
  particles = [];
  lanterns = [];
  cameraMode = 'chase';
  cameraYaw = plane.heading;
  cameraPos = { x: plane.pos.x, y: plane.pos.y + 12, z: plane.pos.z + 36 };
}

function startFlight() {
  audio.startOnFirstGesture();
  resetSortie();
  gameState = 'playing';
}

function poseForScreenshot(name) {
  resetSortie();
  gameState = 'playing';
  mission.score = 2840;
  mission.combo = 2;
  plane.cargo = 5;
  plane.onGround = false;
  if (name === 'cover') {
    mission.elapsed = 74;
    plane.fuel = 86; plane.health = 100; plane.verticalSpeed = 2.4;
    plane.pos = { x: 150, y: 296, z: -30 };
    plane.heading = -1.08; plane.pitch = 0.03; plane.roll = -0.20;
    plane.speed = 64; plane.throttle = 0.78;
    mission.stage = 'rings'; mission.ringIndex = 2;
    mission.ringsPassed = [true, true, false, false, false, false, false];
    mission.say('Thread the city gate — lanterns lit, sun going down.', 999);
  } else if (name === 'cockpit') {
    mission.elapsed = 103;
    plane.fuel = 81; plane.health = 97; plane.verticalSpeed = 0.8;
    plane.pos = { x: 36, y: 264, z: -164 };
    plane.heading = -1.24; plane.pitch = 0.01; plane.roll = 0.10;
    plane.speed = 58; plane.throttle = 0.72;
    mission.stage = 'rings'; mission.ringIndex = 2;
    mission.ringsPassed = [true, true, false, false, false, false, false];
    mission.say('City gate ahead — hold her steady.', 999);
    cameraMode = 'cockpit';
  } else if (name === 'rings') {
    // south of ring 4, banked toward it, so the ring fills the right of the
    // frame while the lighthouse stands large on the coast to the left
    mission.elapsed = 168;
    plane.fuel = 69; plane.health = 92; plane.verticalSpeed = 1.3;
    plane.pos = { x: -700, y: 192, z: -360 };
    plane.heading = -0.65; plane.pitch = 0.01; plane.roll = 0.24;
    plane.speed = 66; plane.throttle = 0.80;
    mission.stage = 'rings'; mission.ringIndex = 3;
    mission.ringsPassed = [true, true, true, false, false, false, false];
    mission.score = 4120;
    mission.say('Out to the lighthouse — mind the sea breeze.', 999);
  } else if (name === 'landing') {
    mission.elapsed = 342;
    plane.health = 88; plane.verticalSpeed = -2.6;
    plane.pos = { x: 618, y: 168, z: 1512 };
    plane.heading = 0.02; plane.pitch = -0.07; plane.roll = -0.04;
    plane.speed = 39; plane.throttle = 0.34;
    plane.cargo = 0; plane.fuel = 41;
    mission.stage = 'land';
    mission.ringsPassed = [true, true, true, true, true, true, true];
    mission.score = 6980;
    mission.say('Final approach — lanterns along the runway guide you home.', 999);
  }
  snapCameraToPlane();
}

function snapCameraToPlane() {
  cameraYaw = plane.heading;
  cameraPitch = plane.pitch * 0.5 - 0.055;
  cameraRoll = plane.roll * 0.55;
  const back = 41;
  cameraPos = {
    x: plane.pos.x - Math.sin(plane.heading) * back,
    y: plane.pos.y + 10,
    z: plane.pos.z + Math.cos(plane.heading) * back,
  };
}

function readInput() {
  const input = { pitch: 0, roll: 0, yaw: 0, throttleUp: false, throttleDown: false, throttleSet: null };
  if (keys.has('KeyW') || keys.has('ArrowUp')) input.pitch += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) input.pitch -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) input.roll -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) input.roll += 1;
  if (keys.has('KeyQ')) input.yaw -= 1;
  if (keys.has('KeyE')) input.yaw += 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight')) input.throttleUp = true;
  if (keys.has('ControlLeft') || keys.has('ControlRight')) input.throttleDown = true;
  if (keys.has('Digit0')) input.throttleSet = 0;
  return input;
}

function spawnParticle(x, y, z, vx, vy, vz, life, size, color) {
  particles.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, color });
  if (particles.length > 420) particles.splice(0, particles.length - 420);
}

function burstAtRing(ring) {
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 42;
    spawnParticle(
      ring.x + Math.cos(a) * r, ring.y + Math.sin(a) * r, ring.z + (Math.random() - 0.5) * 20,
      Math.cos(a) * 9, Math.sin(a) * 9 + 3, (Math.random() - 0.5) * 8,
      0.9 + Math.random() * 0.8, 2.6, '255,214,120');
  }
}

function dropLanternAction() {
  const lantern = plane.dropLantern();
  if (lantern) {
    lanterns.push(lantern);
    audio.lanternChime();
    mission.say(`Lantern away — ${plane.cargo} still aboard.`, 2.6);
  }
}

function updateLanterns(dt) {
  for (const lantern of lanterns) {
    if (lantern.landed) continue;
    lantern.vy = Math.max(lantern.vy - dt * 3.2, -7.5); // parachute descent
    lantern.vx *= 1 - dt * 0.55;
    lantern.vz *= 1 - dt * 0.55;
    lantern.x += lantern.vx * dt + Math.sin(time * 1.6 + lantern.sway) * dt * 3;
    lantern.y += lantern.vy * dt;
    lantern.z += lantern.vz * dt;
    const ground = Math.max(terrainHeight(lantern.x, lantern.z), 3);
    if (lantern.y <= ground + 2) {
      lantern.y = ground + 2;
      lantern.landed = true;
      const nearVillage = Math.hypot(lantern.x + 420, lantern.z - 640) < 300;
      mission.registerLanternLanded(nearVillage);
      for (let i = 0; i < 16; i++) {
        spawnParticle(lantern.x, lantern.y + 3, lantern.z,
          (Math.random() - 0.5) * 8, 4 + Math.random() * 6, (Math.random() - 0.5) * 8,
          1.1, 2.2, '255,214,120');
      }
    }
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.vy += dt * 1.6;
    p.life -= dt / p.maxLife;
  }
  particles = particles.filter(p => p.life > 0);
  if (!plane.onGround && plane.speed > 46 && gameState === 'playing' && !shotMode) {
    const basis = renderer.planeBasis(plane);
    for (const side of [-10.0, 10.0]) {
      spawnParticle(
        plane.pos.x + basis.right[0] * side, plane.pos.y + basis.right[1] * side + 0.9,
        plane.pos.z + basis.right[2] * side,
        -basis.fwd[0] * 6, 0.6, -basis.fwd[2] * 6, 1.3, 0.72, '255,226,196');
    }
  }
  if (plane.crashed && Math.random() < 0.7) {
    spawnParticle(plane.pos.x, plane.pos.y + 3, plane.pos.z,
      (Math.random() - 0.5) * 5, 7 + Math.random() * 6, (Math.random() - 0.5) * 5,
      2.2, 4.5, '70,58,84');
  }
}

function flyDemoAutopilot(dt) {
  // attract mode: the courier circles the valley on her own at dusk
  const cx = -140, cz = -60, radius = 760;
  const angle = time * 0.055;
  plane.pos = {
    x: cx + Math.cos(angle) * radius,
    y: 318 + Math.sin(time * 0.24) * 34,
    z: cz + Math.sin(angle) * radius,
  };
  // tangent heading for the counter-clockwise orbit:
  const vx = -Math.sin(angle), vz = Math.cos(angle);
  plane.heading = Math.atan2(vx, -vz);
  plane.pitch = Math.cos(time * 0.24) * 0.05;
  plane.roll = -0.34;
  plane.speed = 63;
  plane.throttle = 0.74;
  plane.onGround = false;
  plane.propAngle += dt * 72;
  mission.stage = 'rings';
  mission.ringIndex = 2;
}

function updateCamera(dt) {
  if (cameraMode === 'cockpit') {
    const basis = renderer.planeBasis(plane);
    cameraPos = {
      x: plane.pos.x + basis.up[0] * 2.7 + basis.fwd[0] * 0.6,
      y: plane.pos.y + basis.up[1] * 2.7 + basis.fwd[1] * 0.6,
      z: plane.pos.z + basis.up[2] * 2.7 + basis.fwd[2] * 0.6,
    };
    cameraYaw = plane.heading + lookYaw;
    cameraPitch = plane.pitch + lookPitch;
    cameraRoll = plane.roll * 0.82;
    return;
  }
  let yawDelta = plane.heading - cameraYaw;
  while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
  while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
  cameraYaw += yawDelta * (1 - Math.exp(-dt * 2.6));
  cameraPitch = lerp(cameraPitch, plane.pitch * 0.52 - 0.055 + lookPitch, 1 - Math.exp(-dt * 3));
  cameraRoll = lerp(cameraRoll, plane.roll * 0.55, 1 - Math.exp(-dt * 3));
  const back = 40 + plane.speed * 0.05;
  const desired = {
    x: plane.pos.x - Math.sin(cameraYaw + lookYaw) * back,
    y: plane.pos.y + 10 - lookPitch * 26,
    z: plane.pos.z + Math.cos(cameraYaw + lookYaw) * back,
  };
  const groundAtCamera = terrainHeight(desired.x, desired.z) + 6;
  desired.y = Math.max(desired.y, groundAtCamera);
  const blend = 1 - Math.exp(-dt * 4.2);
  cameraPos.x = lerp(cameraPos.x, desired.x, blend);
  cameraPos.y = lerp(cameraPos.y, desired.y, blend);
  cameraPos.z = lerp(cameraPos.z, desired.z, blend);
}

function stepGame(dt) {
  const events = [];
  if (gameState === 'title') {
    flyDemoAutopilot(dt);
  } else if (gameState === 'playing' && !shotMode) {
    plane.applyControls(readInput(), dt);
    plane.stepPhysics(dt, time);
    mission.update(plane, dt, events);
    if (mission.stage === 'done' || mission.stage === 'failed') {
      gameState = 'ended';
      if (mission.stage === 'done') audio.fanfare(); else audio.thud();
    }
  } else if (shotMode) {
    plane.propAngle += dt * 74;
    plane.pos.y += Math.sin(time * 1.7) * dt * 1.1;
  }
  for (const event of events) {
    if (event === 'ring') {
      audio.ringChime(mission.combo);
      burstAtRing({ x: plane.pos.x, y: plane.pos.y, z: plane.pos.z });
    }
    if (event === 'airborne') audio.ringChime(1);
  }
  updateLanterns(dt);
  updateParticles(dt);
  updateCamera(dt);
  audio.updateEngine(plane.throttle, plane.speed, plane.stalled && gameState === 'playing', dt);
  lookYaw = lerp(lookYaw, 0, dt * 0.55);
  lookPitch = lerp(lookPitch, 0, dt * 0.55);
}

function renderFrame() {
  renderer.renderScene({
    plane, mission, time, buildings, trees, clouds, birds, particles, lanterns,
    camera: {
      pos: cameraPos,
      yaw: cameraMode === 'cockpit' ? cameraYaw : cameraYaw + lookYaw,
      pitch: cameraPitch,
      roll: cameraRoll,
      mode: cameraMode,
    },
  });
  if (cameraMode === 'cockpit' && gameState !== 'title') drawCockpitFrame(ctx, W, H, plane, time);
  if (gameState === 'title') {
    drawTitleScreen(ctx, W, H, time);
  } else {
    drawFlightHud(ctx, W, H, plane, mission, renderer, audio.muted);
    if (gameState === 'paused') drawPauseScreen(ctx, W, H);
    if (gameState === 'ended') drawEndScreen(ctx, W, H, plane, mission);
  }
}

let lastTimestamp = performance.now();
function gameLoop(now) {
  const dt = clamp((now - lastTimestamp) / 1000, 0, 0.05);
  lastTimestamp = now;
  time += dt;
  idleSeconds += dt;
  if (gameState !== 'paused') stepGame(dt);
  renderFrame();
  requestAnimationFrame(gameLoop);
}

window.addEventListener('keydown', event => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
  keys.add(event.code);
  idleSeconds = 0;
  if (event.code === 'Enter' && (gameState === 'title' || gameState === 'ended')) startFlight();
  if (event.code === 'KeyR' && gameState !== 'title') startFlight();
  if (event.code === 'KeyP' && (gameState === 'playing' || gameState === 'paused')) {
    gameState = gameState === 'playing' ? 'paused' : 'playing';
  }
  if (event.code === 'KeyC' && gameState === 'playing') {
    cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
    if (cameraMode === 'chase') snapCameraToPlane();
  }
  if (event.code === 'KeyM') { audio.startOnFirstGesture(); audio.toggleMute(); }
  if (event.code === 'Space' && gameState === 'playing' && !event.repeat) {
    audio.startOnFirstGesture();
    dropLanternAction();
  }
});
window.addEventListener('keyup', event => keys.delete(event.code));

let dragging = false, dragX = 0, dragY = 0;
canvas.addEventListener('pointerdown', event => {
  audio.startOnFirstGesture();
  if (gameState === 'title') { startFlight(); return; }
  dragging = true; dragX = event.clientX; dragY = event.clientY;
});
window.addEventListener('pointermove', event => {
  if (!dragging) return;
  lookYaw = clamp(lookYaw + (event.clientX - dragX) * 0.0035, -1.15, 1.15);
  lookPitch = clamp(lookPitch - (event.clientY - dragY) * 0.0028, -0.55, 0.55);
  dragX = event.clientX; dragY = event.clientY;
});
window.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  if (gameState === 'playing') plane.throttle = clamp(plane.throttle - Math.sign(event.deltaY) * 0.07, 0, 1);
}, { passive: false });

if (shotMode) poseForScreenshot(shotMode);
else { mission.stage = 'rings'; mission.ringIndex = 2; }
requestAnimationFrame(gameLoop);
