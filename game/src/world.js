// STARLIGHT DRIFT — the Helios Reach sector.
// Hand-composed landmarks give the map a readable shape; the seed details every surface,
// asteroid, star, and nebula so repeated screenshots of the same seed are identical.

import { RNG, hashSeed, TAU, clamp } from './rng.js';

export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1600;

const PLANET_DEFS = [
  {
    id: 'kestrel',
    name: 'Verdant Kestrel',
    x: 420,
    y: 390,
    radius: 78,
    resource: 'Bio Samples',
    resourceShort: 'BIO',
    amount: 26,
    kind: 'terran',
    colors: ['#d7ff9d', '#62d58d', '#17695f', '#0a2538'],
    accent: '#b8ffb0',
    ring: false,
    lore: 'A riot of engineered forests wrapped around a shallow emerald sea.',
  },
  {
    id: 'ember',
    name: 'Ember Reef',
    x: 1770,
    y: 305,
    radius: 88,
    resource: 'Helium-3',
    resourceShort: 'HE-3',
    amount: 28,
    kind: 'lava',
    colors: ['#ffe0a0', '#ff8b4d', '#9e2a34', '#2a0b25'],
    accent: '#ffb36b',
    ring: true,
    ringTilt: -0.28,
    lore: 'Foundry storms scour a crust rich in fusion-grade helium.',
  },
  {
    id: 'frost',
    name: 'Frostveil',
    x: 330,
    y: 1275,
    radius: 70,
    resource: 'Water Ice',
    resourceShort: 'ICE',
    amount: 22,
    kind: 'ice',
    colors: ['#effcff', '#b1e8ff', '#4f8fba', '#132b50'],
    accent: '#d8f8ff',
    ring: false,
    lore: 'A frozen ocean moon singing with clean, ancient water.',
  },
  {
    id: 'cinder',
    name: 'Cinder Hollow',
    x: 1430,
    y: 1300,
    radius: 76,
    resource: 'Crystal Ore',
    resourceShort: 'ORE',
    amount: 24,
    kind: 'crystal',
    colors: ['#e6c8ff', '#9469e8', '#402a76', '#120a2a'],
    accent: '#c9a8ff',
    ring: false,
    lore: 'A shattered shell of violet crystal grown over a dead world.',
  },
  {
    id: 'tide',
    name: 'Tideglass',
    x: 2085,
    y: 965,
    radius: 68,
    resource: 'Ancient Data',
    resourceShort: 'DATA',
    amount: 20,
    kind: 'ocean',
    colors: ['#c6ffff', '#52d9dc', '#176d91', '#061c3f'],
    accent: '#72f5ea',
    ring: true,
    ringTilt: 0.35,
    lore: 'Sunken archive spires still whisper beneath a world-wide sea.',
  },
  {
    id: 'beacon',
    name: 'Beacon Prime',
    x: 1020,
    y: 760,
    radius: 74,
    resource: 'Relic Parts',
    resourceShort: 'RELIC',
    amount: 20,
    kind: 'home',
    colors: ['#fff1c9', '#e8bd78', '#79583a', '#23182c'],
    accent: '#ffd37a',
    ring: false,
    lore: 'The last lit harbor in the Reach. Its archive waits for your return.',
  },
];

const STATION_DEFS = [
  { id: 'wayfarer', name: 'Wayfarer Wreck', x: 690, y: 900, rotation: 0.22, code: 'WR-03' },
  { id: 'anchor', name: 'Anchor Zero', x: 1560, y: 840, rotation: -0.44, code: 'AZ-11' },
  { id: 'kite', name: "Kite's End", x: 1960, y: 500, rotation: 0.7, code: 'KE-07' },
];

function makeFeatures(rng, planet) {
  const craters = [];
  const blobs = [];
  const lights = [];
  const cracks = [];
  const marks = [];
  const craterCount = planet.kind === 'ice' ? 9 : planet.kind === 'terran' ? 4 : 6;
  for (let i = 0; i < craterCount; i++) {
    const a = rng.float(0, TAU);
    const d = Math.sqrt(rng.next()) * 0.72;
    craters.push({
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      r: rng.float(0.035, 0.13) * planet.radius,
      depth: rng.float(0.15, 0.5),
    });
  }
  for (let i = 0; i < 7; i++) {
    const a = rng.float(0, TAU);
    const d = Math.sqrt(rng.next()) * 0.52;
    blobs.push({
      x: Math.cos(a) * d,
      y: Math.sin(a) * d,
      rx: rng.float(0.14, 0.36) * planet.radius,
      ry: rng.float(0.07, 0.21) * planet.radius,
      rot: rng.float(0, TAU),
      tone: rng.float(-1, 1),
    });
  }
  for (let i = 0; i < 12; i++) {
    lights.push({
      x: rng.float(-0.62, 0.62) * planet.radius,
      y: rng.float(-0.58, 0.62) * planet.radius,
      r: rng.float(0.8, 2.2),
      a: rng.float(0.35, 0.95),
    });
  }
  for (let i = 0; i < 5; i++) {
    const start = rng.float(-0.7, 0.7);
    cracks.push({
      x1: start * planet.radius,
      y1: rng.float(-0.62, 0.62) * planet.radius,
      x2: rng.float(-0.4, 0.55) * planet.radius,
      y2: rng.float(-0.5, 0.58) * planet.radius,
      bend: rng.float(-0.25, 0.25) * planet.radius,
      alpha: rng.float(0.35, 0.8),
    });
  }
  for (let i = 0; i < 5; i++) {
    marks.push({
      x: rng.float(-0.55, 0.55) * planet.radius,
      y: rng.float(-0.48, 0.48) * planet.radius,
      len: rng.float(0.08, 0.3) * planet.radius,
      angle: rng.float(-0.8, 0.8),
    });
  }
  return { craters, blobs, lights, cracks, marks };
}

function makePlanet(seed, def) {
  const rng = new RNG(hashSeed(`planet/${seed}/${def.id}`));
  const x = def.x + rng.float(-10, 10);
  const y = def.y + rng.float(-8, 8);
  return {
    ...def,
    x,
    y,
    rotation: rng.float(0, TAU),
    seed: rng.int(1, 999999),
    features: makeFeatures(rng, def),
    moons: def.kind === 'terran' || def.kind === 'home'
      ? [{ d: def.radius * 2.05, r: 10, a: rng.float(0, TAU), speed: rng.float(0.05, 0.12) }]
      : [],
  };
}

function makeNebulae(rng) {
  const palette = [
    [124, 91, 255, 0.15],
    [65, 222, 189, 0.12],
    [255, 102, 148, 0.1],
    [82, 145, 255, 0.13],
    [255, 174, 88, 0.1],
    [176, 93, 255, 0.1],
  ];
  const fixed = [
    [470, 430, 590],
    [1710, 340, 520],
    [880, 1240, 470],
    [2110, 1030, 460],
    [1170, 470, 390],
    [1980, 470, 350],
    [580, 1110, 300],
  ];
  return fixed.map(([x, y, r], i) => {
    const c = palette[i % palette.length];
    return {
      x: x + rng.float(-60, 60),
      y: y + rng.float(-45, 45),
      radius: r + rng.float(-35, 55),
      color: c,
      squash: rng.float(0.48, 0.8),
      angle: rng.float(0, TAU),
    };
  });
}

function makeStars(seed) {
  const layers = [
    { parallax: 0.12, count: 190, size: [0.6, 1.4], alpha: [0.22, 0.65], tints: ['#d7e9ff', '#88a8db', '#ffe4bf'] },
    { parallax: 0.3, count: 110, size: [0.9, 2.0], alpha: [0.4, 0.9], tints: ['#e9f4ff', '#8edff1', '#ffd8a6'] },
    { parallax: 0.58, count: 55, size: [1.3, 2.8], alpha: [0.55, 1], tints: ['#ffffff', '#a8fbff', '#ffd6c2'] },
  ];
  return layers.map((layer, li) => {
    const rng = new RNG(hashSeed(`stars/${seed}/${li}`));
    const stars = [];
    for (let i = 0; i < layer.count; i++) {
      stars.push({
        x: rng.float(0, 1280),
        y: rng.float(0, 800),
        size: rng.float(layer.size[0], layer.size[1]),
        alpha: rng.float(layer.alpha[0], layer.alpha[1]),
        tint: rng.pick(layer.tints),
        phase: rng.float(0, TAU),
        bright: rng.chance(0.065),
      });
    }
    return { ...layer, stars };
  });
}

function makeAsteroids(seed) {
  const rng = new RNG(hashSeed(`asteroids/${seed}`));
  const fields = [
    { x: 860, y: 285, count: 34, spread: 260, scale: 1 },
    { x: 1680, y: 610, count: 30, spread: 250, scale: 1.2 },
    { x: 730, y: 1210, count: 27, spread: 230, scale: 0.9 },
    { x: 2150, y: 1290, count: 25, spread: 220, scale: 1.1 },
    { x: 1250, y: 1060, count: 15, spread: 190, scale: 0.7 },
  ];
  const asteroids = [];
  for (const field of fields) {
    for (let i = 0; i < field.count; i++) {
      const angle = rng.float(0, TAU);
      const dist = Math.pow(rng.next(), 0.65) * field.spread;
      const radius = rng.float(3, 13) * field.scale;
      const points = [];
      const n = rng.int(6, 9);
      for (let p = 0; p < n; p++) {
        const a = (p / n) * TAU;
        const rr = radius * rng.float(0.7, 1.24);
        points.push([Math.cos(a) * rr, Math.sin(a) * rr]);
      }
      asteroids.push({
        x: clamp(field.x + Math.cos(angle) * dist, 40, WORLD_WIDTH - 40),
        y: clamp(field.y + Math.sin(angle) * dist, 40, WORLD_HEIGHT - 40),
        radius,
        points,
        rotation: rng.float(0, TAU),
        spin: rng.float(-0.25, 0.25),
        shade: rng.float(0.55, 1),
        crater: [rng.float(-0.35, 0.35), rng.float(-0.35, 0.35), rng.float(0.12, 0.28)],
      });
    }
  }
  return { fields, asteroids };
}

export function createWorld(seed = 1) {
  const worldSeed = typeof seed === 'number' ? seed >>> 0 : hashSeed(seed);
  const rng = new RNG(hashSeed(`world/${worldSeed}`));
  const planets = PLANET_DEFS.map((def) => makePlanet(worldSeed, def));
  const stations = STATION_DEFS.map((def) => ({ ...def, radius: 46, fuel: 100 }));
  const asteroidData = makeAsteroids(worldSeed);
  return {
    seed: worldSeed,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    planets,
    stations,
    nebulae: makeNebulae(rng),
    stars: makeStars(worldSeed),
    asteroidFields: asteroidData.fields,
    asteroids: asteroidData.asteroids,
    dust: Array.from({ length: 46 }, () => ({
      x: rng.float(0, WORLD_WIDTH),
      y: rng.float(0, WORLD_HEIGHT),
      r: rng.float(0.4, 1.2),
      a: rng.float(0.08, 0.25),
    })),
  };
}

export function planetById(world, id) {
  return world.planets.find((p) => p.id === id) ?? world.planets[0];
}

export function stationById(world, id) {
  return world.stations.find((s) => s.id === id) ?? world.stations[0];
}
