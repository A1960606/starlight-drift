// STARLIGHT DRIFT — fixed, seed-driven scenes for ?shot=start|play|dock|end.
// These build complete game states without touching Date, performance.now, or Math.random.

import { createState, seedTrail, spawnRing, spawnSpark, computeGrade } from './state.js';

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
  state.ship.thrust = 0.9;
  state.camera.x = 650;
  state.camera.y = 510;
  state.hudPulse = 0.7;
  return state;
}

function makePlayA(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'playing';
  state.time = 252;
  state.fuel = 40;
  state.cargo = 74;
  state.credits = 592;
  state.hull = 84;
  state.hullInvulnUntil = 0;
  setVisited(state, ['beacon', 'ember', 'frost', 'cinder']);
  // Ship sits near the viewport's golden-ratio point, with Kestrel up-left.
  state.ship.x = 780;
  state.ship.y = 524;
  state.ship.angle = -2.78;
  state.ship.vx = -34;
  state.ship.vy = -13;
  state.ship.thrust = 0.82;
  state.camera.x = 630;
  // Camera y keeps Wayfarer Wreck (world 690,900) beyond the station draw cull
  // so its plaque cannot clamp up onto the footer bar.
  state.camera.y = 365;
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
  log(state, 0, 'Departed Beacon Prime // home port charted.', 'system');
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
  return state;
}

function makePlayB(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'playing';
  state.time = 341;
  state.fuel = 60;
  state.cargo = 76;
  state.credits = 608;
  state.hull = 70;
  state.hullInvulnUntil = 0;
  setVisited(state, ['beacon', 'kestrel', 'ember', 'frost']);
  state.ship.x = 1098;
  state.ship.y = 1038;
  state.ship.angle = 0.74;
  state.ship.vx = -14;
  state.ship.vy = 22;
  state.ship.thrust = 0.7;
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
  log(state, 0, 'Departed Beacon Prime // home port charted.', 'system');
  log(state, 39, 'First contact — Verdant Kestrel // 26 Bio Samples.', 'discover');
  log(state, 96, 'First contact — Ember Reef // 28 Helium-3.', 'discover');
  log(state, 149, 'Asteroid field crossed // hull holding at 70%.', 'system');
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
  return state;
}

function makePlay(seed) {
  return seed % 2 === 0 ? makePlayB(seed) : makePlayA(seed);
}

function makeDock(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'playing';
  state.time = 203;
  state.fuel = 100;
  state.hull = 100;
  state.cargo = 54;
  state.credits = 432;
  state.hullInvulnUntil = 0;
  setVisited(state, ['beacon', 'kestrel', 'ember']);
  const station = state.stations.find((s) => s.id === 'wayfarer') ?? state.stations[0];
  // Wreck + ship ride the center-lower third (vertical ~45-53%), with the ship
  // approaching from the lower right so the plaque under the wreck stays fully
  // readable. Camera y 940 keeps the Kestrel wholly above the viewport and the
  // Frostveil arc tucked behind the discovery log — no half worlds up top.
  state.ship.x = station.x + 150;
  state.ship.y = station.y + 20;
  state.ship.angle = Math.atan2(station.y - state.ship.y, station.x - state.ship.x);
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.thrust = 0.12;
  state.camera.x = 830;
  state.camera.y = 940;
  state.course = null;
  state.dockedAt = station.id;
  state.dockedUntil = state.time + 60;
  clearLog(state);
  log(state, 0, 'Departed Beacon Prime // home port charted.', 'system');
  log(state, 63, 'First contact — Verdant Kestrel // 26 Bio Samples.', 'discover');
  log(state, 129, 'First contact — Ember Reef // 28 Helium-3.', 'discover');
  log(state, 171, 'Docked at Wayfarer Wreck // fuel topped, hull weld underway.', 'fuel');
  log(state, 203, 'Hull patched +40 // Wayfarer Wreck.', 'fuel');
  state.notification = {
    text: 'FUEL 100 / 100',
    detail: 'HULL PATCHED +40 · WAYFARER WRECK',
    tone: 'good',
    until: 9999,
  };
  // Static weld sparks and a repair ring sell "in progress" without any timer.
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const rad = station.radius + 3 + (i % 4) * 5;
    spawnSpark(
      state,
      station.x + Math.cos(a) * rad,
      station.y + Math.sin(a) * rad,
      i % 3 === 0 ? '#ffd37a' : '#79f4ce',
      45,
    );
  }
  spawnRing(state, station.x, station.y, '#79f4ce', station.radius + 20);
  seedTrail(state, 18, 4);
  return state;
}

function makeEnd(seed) {
  const state = createState(seed, { shot: true });
  state.mode = 'won';
  state.time = 468;
  state.fuel = 52;
  state.hull = 86;
  state.cargo = 120;
  state.credits = 960;
  setVisited(state, ['kestrel', 'ember', 'frost', 'cinder', 'tide', 'beacon']);
  state.ship.x = 1104;
  state.ship.y = 906;
  state.ship.angle = -1.58;
  state.ship.thrust = 0.55;
  state.camera.x = 1010;
  state.camera.y = 790;
  clearLog(state);
  log(state, 0, 'Departed Beacon Prime // home port charted.', 'system');
  log(state, 52, 'First contact — Verdant Kestrel // 26 Bio Samples.', 'discover');
  log(state, 109, 'First contact — Ember Reef // 28 Helium-3.', 'discover');
  log(state, 166, 'First contact — Frostveil // 22 Water Ice.', 'discover');
  log(state, 214, 'Refuel — Wayfarer Wreck // +61 fuel cells scavenged.', 'fuel');
  log(state, 244, 'First contact — Cinder Hollow // 24 Crystal Ore.', 'discover');
  log(state, 332, 'First contact — Tideglass // 20 Ancient Data.', 'discover');
  log(state, 468, 'Mission complete // expedition archive transmitted to Beacon Prime.', 'win');
  const grade = computeGrade(state);
  state.summary = {
    time: state.time,
    cargo: state.cargo,
    credits: state.credits,
    visited: 6,
    fuel: state.fuel,
    hull: state.hull,
    grade,
    log: state.log.slice(),
  };
  state.notification = {
    text: 'ARCHIVE TRANSMITTED',
    detail: 'Beacon Prime // Helios Reach expedition complete',
    tone: 'win',
    until: 9999,
  };
  seedTrail(state, 26, 3);
  return state;
}

export function createShot(shot, seed = 1) {
  const safeSeed = Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 1;
  if (shot === 'play') return makePlay(safeSeed);
  if (shot === 'dock') return makeDock(safeSeed);
  if (shot === 'end') return makeEnd(safeSeed);
  return makeTitle(safeSeed);
}

export const SHOT_NAMES = ['start', 'play', 'dock', 'end'];
