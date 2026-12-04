// STARLIGHT DRIFT — run state, docking rules, discovery log, win/lose conditions.

import { createWorld } from './world.js';
import { RNG, clamp, distance, hashSeed, TAU } from './rng.js';

export const GOAL_RESOURCES = 120;
export const MAX_FUEL = 100;
export const PLANET_DOCK_PAD = 42;
export const STATION_DOCK_PAD = 26;

export function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtNumber(n) {
  return Math.round(n).toLocaleString('en-US');
}

export function addLog(state, text, kind = 'info', at = null) {
  state.log.push({ time: at === null ? state.time : at, text, kind });
  if (state.log.length > 80) state.log.shift();
}

export function notify(state, text, detail = '', tone = 'info', duration = 3.8) {
  state.notification = { text, detail, tone, until: state.time + duration };
}

export function createState(seed = 1, options = {}) {
  const world = createWorld(seed);
  const beacon = world.planets.find((p) => p.id === 'beacon');
  const planets = world.planets.map((p) => ({ ...p, remaining: p.amount, visited: false }));
  const ship = {
    x: beacon.x + 178,
    y: beacon.y + 186,
    angle: -2.16,
    vx: 0,
    vy: 0,
    thrust: 0,
  };
  const state = {
    seed: world.seed,
    shot: Boolean(options.shot),
    mode: 'title',
    world,
    planets,
    stations: world.stations.map((s) => ({ ...s })),
    visited: new Set(),
    collected: new Set(),
    log: [],
    time: 0,
    fuel: MAX_FUEL,
    maxFuel: MAX_FUEL,
    cargo: 0,
    credits: 260,
    ship,
    camera: { x: ship.x, y: ship.y, shake: 0 },
    course: null,
    notification: null,
    nearest: null,
    trail: [],
    sparks: [],
    rings: [],
    muted: false,
    ui: {},
    summary: null,
    completedAt: null,
    trailTimer: 0,
    fxRng: new RNG(hashSeed(`fx/${world.seed}`)),
    lastInput: null,
  };
  return state;
}

export function newRun(seed) {
  const state = createState(seed, { shot: false });
  state.mode = 'playing';
  state.time = 0;
  state.fuel = MAX_FUEL;
  state.cargo = 0;
  state.credits = 260;
  addLog(state, 'Launch clamps released // Helios Reach charts synced.', 'system');
  notify(state, 'EXPEDITION LIVE', 'Chart six worlds · recover 120 resource units', 'scan', 4.5);
  return state;
}

export function getObjective(state) {
  if (state.mode === 'won') {
    return { label: 'ARCHIVE DELIVERED', detail: 'The Helios Reach is charted. Beacon Prime has the record.', ready: true };
  }
  if (state.visited.size >= 6 && state.cargo >= GOAL_RESOURCES) {
    return {
      label: 'RETURN TO BEACON PRIME',
      detail: 'All six worlds charted. Transmit the expedition archive at the home world.',
      ready: true,
    };
  }
  const missing = 6 - state.visited.size;
  return {
    label: 'CHART THE HELIOS REACH',
    detail: `${state.visited.size}/6 worlds charted · ${Math.min(state.cargo, GOAL_RESOURCES)}/${GOAL_RESOURCES} resource units${missing === 0 ? ' · return home' : ''}`,
    ready: false,
  };
}

export function nearestContact(state) {
  let best = null;
  for (const p of state.planets) {
    const d = distance(state.ship.x, state.ship.y, p.x, p.y);
    const edge = d - p.radius;
    if (best === null || edge < best.edge) best = { kind: 'planet', target: p, distance: d, edge };
  }
  for (const s of state.stations) {
    const d = distance(state.ship.x, state.ship.y, s.x, s.y);
    const edge = d - s.radius;
    if (best === null || edge < best.edge) best = { kind: 'station', target: s, distance: d, edge };
  }
  return best;
}

export function canDock(state, kind, target) {
  const d = distance(state.ship.x, state.ship.y, target.x, target.y);
  return d <= target.radius + (kind === 'planet' ? PLANET_DOCK_PAD : STATION_DOCK_PAD);
}

export function dockableNow(state) {
  const nearest = nearestContact(state);
  if (!nearest) return null;
  return canDock(state, nearest.kind, nearest.target) ? nearest : null;
}

export function plotCourse(state, kind, target) {
  state.course = {
    kind,
    id: target.id,
    x: target.x,
    y: target.y,
    name: target.name,
    resource: target.resource ?? null,
    radius: target.radius,
  };
  const detail = kind === 'planet'
    ? `${target.resource} · ${target.remaining ?? target.amount} units remain`
    : 'Derelict fuel cache · refuel on arrival';
  notify(state, 'COURSE PLOTTED', `${target.name} // ${detail}`, 'scan', 2.8);
  addLog(state, `Course plotted → ${target.name}.`, 'system');
}

export function plotFreeCourse(state, x, y) {
  state.course = { kind: 'point', id: null, x, y, name: 'Waypoint', resource: null, radius: 0 };
  notify(state, 'WAYPOINT SET', `Open-space vector // ${Math.round(x)}, ${Math.round(y)}`, 'scan', 2.2);
}

export function dockAt(state, kind, target) {
  if (state.mode !== 'playing') return null;
  if (!canDock(state, kind, target)) return null;
  state.course = null;
  if (kind === 'station') {
    const need = state.maxFuel - state.fuel;
    state.fuel = state.maxFuel;
    if (need > 0.4) {
      addLog(state, `Refuel — ${target.name} // +${Math.round(need)} fuel cells scavenged.`, 'fuel');
      notify(state, `FUEL ${Math.round(state.fuel)} / ${state.maxFuel}`, `${target.name} fuel cache tapped`, 'good', 3.4);
      spawnRing(state, target.x, target.y, '#79f4ce', 80);
    } else {
      addLog(state, `Docked at ${target.name} // tanks already full.`, 'fuel');
      notify(state, 'TANKS FULL', `${target.name} // no fuel transferred`, 'info', 2.4);
    }
    return { kind: 'station', target, refuelled: Math.max(0, need) };
  }

  const firstVisit = !state.visited.has(target.id);
  target.visited = true;
  state.visited.add(target.id);
  if (target.remaining > 0) {
    const amount = target.remaining;
    target.remaining = 0;
    state.collected.add(target.id);
    state.cargo += amount;
    state.credits += amount * 8;
    const headline = firstVisit ? 'FIRST CONTACT' : 'RECOVERY COMPLETE';
    addLog(state, `${firstVisit ? 'First contact' : 'Recovery'} — ${target.name} // ${amount} ${target.resource}.`, 'discover');
    notify(state, `${headline} // +${amount} ${target.resourceShort}`, `${target.name} archive synced · +${amount * 8} credits`, 'good', 4.6);
    spawnRing(state, target.x, target.y, target.accent, target.radius * 1.8);
    for (let i = 0; i < 16; i++) spawnSpark(state, target.x, target.y, target.accent);
  } else {
    addLog(state, `Contact — ${target.name} // resource deposit already recovered.`, 'info');
    notify(state, 'DEPOSIT EMPTY', `${target.name} // no resources remain`, 'info', 2.6);
  }

  if (target.id === 'beacon') {
    if (state.visited.size >= 6 && state.cargo >= GOAL_RESOURCES) {
      completeMission(state);
    } else if (state.visited.size >= 6 || state.cargo >= GOAL_RESOURCES) {
      addLog(state, 'Beacon Prime archive ready // mission requirements not yet complete.', 'system');
    } else {
      addLog(state, `Beacon Prime // return when all six worlds are charted and ${GOAL_RESOURCES} units are aboard.`, 'system');
    }
  }
  return { kind: 'planet', target, amount: target.amount, firstVisit };
}

export function completeMission(state) {
  if (state.mode !== 'playing') return;
  state.mode = 'won';
  state.completedAt = state.time;
  addLog(state, 'Mission complete // expedition archive transmitted to Beacon Prime.', 'win');
  state.summary = {
    time: state.time,
    cargo: state.cargo,
    credits: state.credits,
    visited: state.visited.size,
    fuel: state.fuel,
    log: state.log.slice(),
  };
  notify(state, 'MISSION COMPLETE', 'The Helios Reach is on the record.', 'win', 999);
  spawnRing(state, state.ship.x, state.ship.y, '#ffd37a', 160);
}

export function failMission(state, reason) {
  if (state.mode !== 'playing') return;
  state.mode = 'lost';
  state.completedAt = state.time;
  addLog(state, `Signal lost // ${reason}`, 'danger');
  state.summary = {
    time: state.time,
    cargo: state.cargo,
    credits: state.credits,
    visited: state.visited.size,
    fuel: 0,
    reason,
    log: state.log.slice(),
  };
}

export function spawnSpark(state, x, y, color, speed = 90) {
  const r = state.fxRng;
  const a = r.float(0, TAU);
  const v = r.float(speed * 0.25, speed);
  state.sparks.push({
    x: x + r.float(-8, 8),
    y: y + r.float(-8, 8),
    vx: Math.cos(a) * v,
    vy: Math.sin(a) * v,
    life: r.float(0.45, 1.1),
    maxLife: 1.1,
    size: r.float(1, 2.8),
    color,
  });
}

export function spawnRing(state, x, y, color, radius = 90) {
  state.rings.push({ x, y, color, radius, life: 1.1, maxLife: 1.1 });
}

export function seedTrail(state, count, seedOffset = 0) {
  const rng = new RNG(hashSeed(`trail/${state.seed}/${seedOffset}`));
  state.trail = [];
  const c = Math.cos(state.ship.angle);
  const s = Math.sin(state.ship.angle);
  for (let i = 0; i < count; i++) {
    const back = rng.float(16, 150);
    const side = rng.float(-9, 9);
    state.trail.push({
      x: state.ship.x - c * back - s * side,
      y: state.ship.y - s * back + c * side,
      vx: -c * rng.float(8, 22) + rng.float(-5, 5),
      vy: -s * rng.float(8, 22) + rng.float(-5, 5),
      life: rng.float(0.2, 1),
      maxLife: 1,
      size: rng.float(1.2, 4.2),
      color: rng.chance(0.68) ? '#67f5ff' : '#ffbf69',
    });
  }
  state.ship.thrust = 0.72;
}

export function emitTrail(state) {
  const r = state.fxRng;
  const c = Math.cos(state.ship.angle);
  const s = Math.sin(state.ship.angle);
  state.trail.push({
    x: state.ship.x - c * 18 + r.float(-3, 3),
    y: state.ship.y - s * 18 + r.float(-3, 3),
    vx: -c * r.float(12, 30) + state.ship.vx * 0.12 + r.float(-6, 6),
    vy: -s * r.float(12, 30) + state.ship.vy * 0.12 + r.float(-6, 6),
    life: r.float(0.45, 0.95),
    maxLife: 1,
    size: r.float(1.4, 4),
    color: r.chance(0.7) ? '#6ef7ff' : '#ffc26f',
  });
  if (state.trail.length > 130) state.trail.shift();
  state.trailTimer = 0;
}

export function updateParticles(state, dt) {
  for (let i = state.trail.length - 1; i >= 0; i--) {
    const p = state.trail[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 0.8;
    if (p.life <= 0) state.trail.splice(i, 1);
  }
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const p = state.sparks[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.15, dt);
    p.vy *= Math.pow(0.15, dt);
    p.life -= dt;
    if (p.life <= 0) state.sparks.splice(i, 1);
  }
  for (let i = state.rings.length - 1; i >= 0; i--) {
    const ring = state.rings[i];
    ring.life -= dt;
    ring.radius += dt * 90;
    if (ring.life <= 0) state.rings.splice(i, 1);
  }
}

export function clampToWorld(state, x, y, pad = 24) {
  return {
    x: clamp(x, pad, state.world.width - pad),
    y: clamp(y, pad, state.world.height - pad),
  };
}

export function logHighlights(state, count = 4) {
  const discoveries = state.log.filter((e) => e.kind === 'discover');
  const source = discoveries.length >= count ? discoveries : state.log;
  return source.slice(-count);
}
