// STARLIGHT DRIFT — fixed, seed-driven scenes for ?shot=start|play|end.
// These build complete game states without touching Date, performance.now, or Math.random.

import { createState, seedTrail, getObjective } from './state.js';

function clearLog(state) {
  state.log = [];
}

function setVisited(state, ids) {
  state.visited = new Set(ids);
  for (const planet of state.planets) {
    const found = ids.includes(planet.id);
    planet.visited = found;
    planet.remaining = found ? 0 : planet.amount;
    if (found) state.collected.add(planet.id);
  }
}

function log(state, time, text, kind = 'info') {
  state.log.push({ time, text, kind });
}

function makeTitle(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'title';
  state.time = 0;
  state.ship.x = 626;
  state.ship.y = 582;
  state.ship.angle = -0.62;
  state.camera.x = 650;
  state.camera.y = 510;
  state.hudPulse = 0.7;
  return state;
}

function makePlayA(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'playing';
  state.time = 252;
  state.fuel = 64;
  state.cargo = 74;
  state.credits = 686;
  setVisited(state, ['ember', 'frost', 'cinder']);
  state.ship.x = 896;
  state.ship.y = 640;
  state.ship.angle = -2.38;
  state.ship.vx = 27;
  state.ship.vy = -18;
  state.camera.x = 460;
  state.camera.y = 400;
  state.course = {
    kind: 'planet',
    id: 'kestrel',
    x: 420,
    y: 390,
    name: 'Verdant Kestrel',
    resource: 'Bio Samples',
    radius: 78,
  };
  clearLog(state);
  log(state, 0, 'Launch clamps released // Helios Reach charts synced.', 'system');
  log(state, 28, 'Long-range ping resolved — Ember Reef, bearing 041.', 'scan');
  log(state, 74, 'First contact — Ember Reef // 28 Helium-3.', 'discover');
  log(state, 121, 'Refuel — Wayfarer Wreck // +58 fuel cells scavenged.', 'fuel');
  log(state, 164, 'First contact — Frostveil // 22 Water Ice.', 'discover');
  log(state, 214, 'First contact — Cinder Hollow // 24 Crystal Ore.', 'discover');
  log(state, 246, 'Verdant Kestrel ahead // biosignature bloom detected.', 'scan');
  state.notification = {
    text: 'LONG-RANGE SCAN',
    detail: 'Verdant Kestrel · 26 Bio Samples',
    tone: 'scan',
    until: 9999,
  };
  seedTrail(state, 34, 1);
  state.ship.thrust = 0.8;
  return state;
}

function makePlayB(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'playing';
  state.time = 341;
  state.fuel = 71;
  state.cargo = 76;
  state.credits = 824;
  setVisited(state, ['kestrel', 'ember', 'frost']);
  state.ship.x = 1098;
  state.ship.y = 1038;
  state.ship.angle = 0.74;
  state.ship.vx = -14;
  state.ship.vy = 22;
  state.camera.x = 1165;
  state.camera.y = 987;
  state.course = {
    kind: 'planet',
    id: 'cinder',
    x: 1430,
    y: 1300,
    name: 'Cinder Hollow',
    resource: 'Crystal Ore',
    radius: 76,
  };
  clearLog(state);
  log(state, 0, 'Launch clamps released // Helios Reach charts synced.', 'system');
  log(state, 39, 'First contact — Verdant Kestrel // 26 Bio Samples.', 'discover');
  log(state, 96, 'First contact — Ember Reef // 28 Helium-3.', 'discover');
  log(state, 149, 'Asteroid field crossed // hull holding at 98%.', 'system');
  log(state, 203, 'Refuel — Anchor Zero // +44 fuel cells scavenged.', 'fuel');
  log(state, 291, 'First contact — Frostveil // 22 Water Ice.', 'discover');
  log(state, 334, 'Cinder Hollow ahead // crystal bloom reads 24 units.', 'scan');
  state.notification = {
    text: 'PROSPECT LOCKED',
    detail: 'Cinder Hollow · 24 Crystal Ore',
    tone: 'scan',
    until: 9999,
  };
  seedTrail(state, 30, 2);
  state.ship.thrust = 0.7;
  return state;
}

function makePlay(seed) {
  return seed % 2 === 0 ? makePlayB(seed) : makePlayA(seed);
}

function makeEnd(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'won';
  state.time = 512;
  state.fuel = 52;
  state.cargo = 140;
  state.credits = 1380;
  setVisited(state, ['kestrel', 'ember', 'frost', 'cinder', 'tide', 'beacon']);
  state.ship.x = 1104;
  state.ship.y = 906;
  state.ship.angle = -1.58;
  state.camera.x = 1010;
  state.camera.y = 790;
  clearLog(state);
  log(state, 0, 'Launch clamps released // Helios Reach charts synced.', 'system');
  log(state, 58, 'First contact — Verdant Kestrel // 26 Bio Samples.', 'discover');
  log(state, 126, 'First contact — Ember Reef // 28 Helium-3.', 'discover');
  log(state, 179, 'Refuel — Wayfarer Wreck // +61 fuel cells scavenged.', 'fuel');
  log(state, 233, 'First contact — Frostveil // 22 Water Ice.', 'discover');
  log(state, 301, 'First contact — Cinder Hollow // 24 Crystal Ore.', 'discover');
  log(state, 376, 'First contact — Tideglass // 20 Ancient Data.', 'discover');
  log(state, 429, 'First contact — Beacon Prime // 20 Relic Parts.', 'discover');
  log(state, 512, 'Mission complete // archive transmitted to Beacon Prime.', 'win');
  state.summary = {
    time: 512,
    cargo: 140,
    credits: 1380,
    visited: 6,
    fuel: 52,
    log: state.log.slice(),
  };
  state.notification = {
    text: 'ARCHIVE TRANSMITTED',
    detail: 'Beacon Prime // Helios Reach expedition complete',
    tone: 'win',
    until: 9999,
  };
  seedTrail(state, 26, 3);
  state.ship.thrust = 0.55;
  return state;
}

export function createShot(shot, seed = 1) {
  const safeSeed = Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 1;
  if (shot === 'play') return makePlay(safeSeed);
  if (shot === 'end') return makeEnd(safeSeed);
  return makeTitle(safeSeed);
}

export const SHOT_NAMES = ['start', 'play', 'end'];
