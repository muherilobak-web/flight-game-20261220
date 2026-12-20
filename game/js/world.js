// world.js — deterministic dusk valley: river, fields, city, forest, coast, runway
export const WORLD = { size: 4400, seaLevel: 2, runway: { x: 620, z: 980, heading: -Math.PI / 2, length: 520, width: 46 } };

export function seededRandom(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function riverCenterX(z) {
  return -260 + Math.sin(z * 0.0016) * 420 + Math.sin(z * 0.00043 + 1.7) * 260;
}

function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const hash = (a, b) => {
    let n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return hash(xi, zi) * (1 - u) * (1 - v) + hash(xi + 1, zi) * u * (1 - v)
       + hash(xi, zi + 1) * (1 - u) * v + hash(xi + 1, zi + 1) * u * v;
}

export function terrainHeight(x, z) {
  const coast = Math.max(0, (-x - 1050) / 900);            // sea opens to the west
  const ridge = Math.max(0, (x - 950) / 1100);            // snowy ridge to the east
  const north = Math.max(0, (-z - 1300) / 1000);
  let h = 26 + smoothNoise(x * 0.0016, z * 0.0016) * 90
        + smoothNoise(x * 0.006, z * 0.006) * 22;
  h += ridge * ridge * 560 + north * north * 300;
  h += Math.max(0, smoothNoise(x * 0.0009 + 9, z * 0.0009) - 0.62) * 380;
  const riverDist = Math.abs(x - riverCenterX(z));
  const riverCarve = Math.max(0, 1 - riverDist / 260);
  h = h * (1 - riverCarve * 0.88) + 4 * riverCarve;
  h -= coast * coast * 130;
  const rw = WORLD.runway;
  const along = Math.abs(z - rw.z), across = Math.abs(x - rw.x);
  const flat = Math.max(0, 1 - Math.max(along / 420, across / 300));
  h = h * (1 - flat * flat) + 30 * flat * flat;
  const corridor = Math.max(0, 1 - Math.abs(x - rw.x) / 260)
    * Math.max(0, 1 - Math.max(0, z - 1500) / 500)
    * (z > 620 ? 1 : 0);
  h = h * (1 - corridor * corridor * 0.92) + 30 * corridor * corridor * 0.92;
  const cityFlat = Math.max(0, 1 - Math.hypot(x + 120, z + 260) / 560);
  h = h * (1 - cityFlat * cityFlat * 0.9) + 22 * cityFlat * cityFlat * 0.9;
  return h;
}

export function isWater(x, z, h) {
  if (h < WORLD.seaLevel + 1.5) return true;
  return Math.abs(x - riverCenterX(z)) < 62 && h < 14;
}

const FIELD_COLORS = ['#7fae4c', '#a9b84a', '#d9a84e', '#5d9448', '#c98f3d', '#8fbf5a', '#b5c25e', '#6aa354'];

export function terrainColor(x, z, h, slope) {
  if (isWater(x, z, h)) return null; // water drawn separately with sun glitter
  if (h > 330) return slope > 0.55 ? '#8d8fa8' : '#f2ecf4';
  if (h > 210) return slope > 0.5 ? '#6f6478' : '#7d8a68';
  if (h < 9) return '#e3c188';
  const cellX = Math.floor((x + 2200) / 210), cellZ = Math.floor((z + 2200) / 210);
  const inValley = h < 95 && Math.abs(x - riverCenterX(z)) > 90 && x > -1050 && x < 900;
  if (inValley && (cellX + cellZ) % 3 !== 0) {
    const pick = Math.abs(Math.sin(cellX * 39.7 + cellZ * 17.3) * 997) % FIELD_COLORS.length;
    return FIELD_COLORS[Math.floor(pick)];
  }
  const forest = smoothNoise(x * 0.004 + 40, z * 0.004);
  if (forest > 0.52 && h > 45) return '#2f5d3a';
  return h < 60 ? '#6f9a4e' : '#5c7f4a';
}

export function buildCity() {
  const rand = seededRandom(20261220);
  const buildings = [];
  for (let i = 0; i < 150; i++) {
    const a = rand() * Math.PI * 2, r = Math.pow(rand(), 0.6) * 430;
    const x = -120 + Math.cos(a) * r, z = -260 + Math.sin(a) * r * 0.82;
    if (Math.abs(x - riverCenterX(z)) < 95) continue;
    const tall = Math.max(0, 1 - r / 430);
    buildings.push({
      x, z, w: 26 + rand() * 34, d: 26 + rand() * 34,
      h: 30 + rand() * 48 + tall * tall * 118,
      tone: rand(), seed: rand() * 1000,
    });
  }
  for (let i = 0; i < 46; i++) { // harbour village on the coast
    const x = -1080 + rand() * 260, z = 520 + rand() * 620;
    buildings.push({ x, z, w: 24 + rand() * 22, d: 24 + rand() * 22, h: 22 + rand() * 34, tone: rand(), seed: rand() * 1000 });
  }
  return buildings;
}

export function buildForest() {
  const rand = seededRandom(777001);
  const trees = [];
  for (let i = 0; i < 2600 && trees.length < 900; i++) {
    const x = (rand() - 0.5) * 4000, z = (rand() - 0.5) * 4000;
    const h = terrainHeight(x, z);
    if (h < 42 || h > 300 || isWater(x, z, h)) continue;
    if (Math.hypot(x + 120, z + 260) < 500) continue;
    if (Math.abs(x - WORLD.runway.x) < 160 && Math.abs(z - WORLD.runway.z) < 420) continue;
    if (smoothNoise(x * 0.004 + 40, z * 0.004) < 0.5) continue;
    trees.push({ x, z, h, s: 0.75 + rand() * 0.9, tone: rand() });
  }
  return trees;
}

export function buildClouds() {
  const rand = seededRandom(424242);
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: (rand() - 0.5) * 5200, y: 520 + rand() * 340, z: (rand() - 0.5) * 5200,
      r: 130 + rand() * 260, puffs: 4 + Math.floor(rand() * 4), seed: rand() * 10,
    });
  }
  return clouds;
}

export function buildBirds() {
  const rand = seededRandom(13579);
  const birds = [];
  for (let i = 0; i < 26; i++) {
    birds.push({ cx: -500 + rand() * 900, cz: -700 + rand() * 1300, r: 90 + rand() * 220, h: 240 + rand() * 180, phase: rand() * 6.28, speed: 0.05 + rand() * 0.05 });
  }
  return birds;
}

export const CHECKPOINT_RINGS = [
  { x: 620, y: 150, z: 430, label: 'Climb out over the fields' },
  { x: 180, y: 210, z: 120, label: 'Follow the river bend' },
  { x: -260, y: 250, z: -260, label: 'Thread the city gate' },
  { x: -760, y: 220, z: -560, label: 'Out to the lighthouse' },
  { x: -980, y: 190, z: 180, label: 'Skim the harbour lights' },
  { x: -420, y: 260, z: 640, label: 'Drop the lanterns at the village' },
  { x: 240, y: 200, z: 880, label: 'Turn for home' },
];
