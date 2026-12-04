// STARLIGHT DRIFT — boot, query handling, flight loop, interaction, and oscillator audio.

import { clamp, angleDelta, pointInRect, TAU, distance } from './rng.js';
import { createState, newRun, dockAt, dockableNow, plotCourse, plotFreeCourse, completeMission, failMission, updateParticles, emitTrail, notify, checkAsteroidCollisions, GOAL_RESOURCES } from './state.js';
import { createShot } from './shots.js';
import { renderGame, screenToWorld, VIEW_W, VIEW_H } from './render.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
if (!canvas) throw new Error('STARLIGHT DRIFT: missing canvas');
const ctx = canvas.getContext('2d', { alpha: false });

function makeAudio() {
  const api = {
    muted: false,
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    unlocked: false,
  };

  function ensure() {
    if (api.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      api.ctx = new AC();
      api.master = api.ctx.createGain();
      api.master.gain.value = api.muted ? 0 : 0.7;
      api.master.connect(api.ctx.destination);
      api.engineOsc = api.ctx.createOscillator();
      api.engineOsc.type = 'triangle';
      api.engineOsc.frequency.value = 52;
      api.engineGain = api.ctx.createGain();
      api.engineGain.gain.value = 0;
      api.engineOsc.connect(api.engineGain);
      api.engineGain.connect(api.master);
      api.engineOsc.start();
      return true;
    } catch {
      api.ctx = null;
      return false;
    }
  }

  function unlock() {
    if (!ensure()) return;
    if (api.ctx.state === 'suspended') api.ctx.resume().catch(() => {});
    api.unlocked = true;
  }

  function setMuted(muted) {
    api.muted = Boolean(muted);
    if (api.master && api.ctx) api.master.gain.setTargetAtTime(api.muted ? 0 : 0.7, api.ctx.currentTime, 0.02);
  }

  function tone(freq, duration = 0.12, type = 'sine', volume = 0.05, slide = 0, delay = 0) {
    if (!api.ctx || api.muted) return;
    const t0 = api.ctx.currentTime + delay;
    const osc = api.ctx.createOscillator();
    const gain = api.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), t0);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(api.master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  function setEngine(level) {
    if (!api.ctx || !api.engineGain) return;
    const safe = clamp(level, 0, 1);
    const now = api.ctx.currentTime;
    api.engineGain.gain.setTargetAtTime(safe * 0.036, now, 0.09);
    api.engineOsc.frequency.setTargetAtTime(44 + safe * 28, now, 0.12);
  }

  return {
    unlock,
    setMuted,
    setEngine,
    get muted() {
      return api.muted;
    },
    click() {
      tone(540, 0.07, 'sine', 0.035, 140);
    },
    course() {
      tone(440, 0.08, 'sine', 0.026, 70);
      tone(660, 0.07, 'triangle', 0.02, 40, 0.055);
    },
    dock() {
      tone(210, 0.16, 'triangle', 0.04, 70);
      tone(315, 0.13, 'sine', 0.025, 0, 0.06);
    },
    fuel() {
      tone(350, 0.1, 'sine', 0.035, 120);
      tone(520, 0.12, 'sine', 0.03, 160, 0.075);
    },
    discover() {
      tone(523.25, 0.16, 'sine', 0.04, 0);
      tone(659.25, 0.16, 'sine', 0.035, 0, 0.09);
      tone(783.99, 0.22, 'triangle', 0.03, 0, 0.18);
    },
    warn() {
      tone(150, 0.18, 'square', 0.025, -30);
      tone(130, 0.2, 'square', 0.02, -30, 0.16);
    },
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.42, 'triangle', 0.035, 0, i * 0.13));
    },
    loss() {
      [330, 277, 220, 165].forEach((f, i) => tone(f, 0.4, 'sine', 0.035, -20, i * 0.14));
    },
  };
}

const audio = makeAudio();
const params = new URLSearchParams(window.location.search);
const shotParam = params.get('shot');
const isShot = ['start', 'play', 'dock', 'end'].includes(shotParam);
const rawSeed = Number(params.get('seed'));
const baseSeed = Number.isFinite(rawSeed) && rawSeed > 0 ? Math.floor(rawSeed) : isShot ? 1 : (Math.floor(Date.now() / 997) % 900000) + 1;

let state;
let input = null;
let lastFrame = 0;
let runCounter = 0;

function currentSeed() {
  return (baseSeed + runCounter * 7919) % 1000000 || 1;
}

function beginRun(fromTitle = false) {
  runCounter += 1;
  state = newRun(currentSeed());
  state.muted = audio.muted;
  state.lowFuelWarned = false;
  state.strandedTimer = 0;
  state.strandedWarned = false;
  state.ui = {};
  audio.unlock();
  if (fromTitle) {
    audio.click();
    audio.setEngine(0.22);
  }
}

function restartRun() {
  audio.unlock();
  audio.click();
  runCounter += 1;
  state = newRun(currentSeed());
  state.muted = audio.muted;
  state.lowFuelWarned = false;
  state.strandedTimer = 0;
  state.strandedWarned = false;
  audio.setEngine(0.15);
}

function toggleMute() {
  audio.unlock();
  audio.setMuted(!audio.muted);
  state.muted = audio.muted;
  if (state.mode === 'playing') notify(state, audio.muted ? 'AUDIO MUTED' : 'AUDIO ONLINE', 'M toggles the synth beeps and engine hum', 'info', 2.2);
}

function hudHit(x, y) {
  return (
    pointInRect(x, y, { x: 24, y: 20, w: 356, h: 238 }) ||
    pointInRect(x, y, { x: 934, y: 20, w: 322, h: 190 }) ||
    pointInRect(x, y, { x: 934, y: 218, w: 322, h: 126 }) ||
    pointInRect(x, y, { x: 24, y: 566, w: 500, h: 192 }) ||
    pointInRect(x, y, { x: 450, y: 766, w: 500, h: 22 })
  );
}

function findClickedTarget(worldX, worldY) {
  let best = null;
  for (const planet of state.planets) {
    const d = distance(worldX, worldY, planet.x, planet.y);
    if (d <= planet.radius + 24 && (best === null || d - planet.radius < best.edge)) {
      best = { kind: 'planet', target: planet, edge: d - planet.radius };
    }
  }
  for (const station of state.stations) {
    const d = distance(worldX, worldY, station.x, station.y);
    if (d <= station.radius + 28 && (best === null || d - station.radius < best.edge)) {
      best = { kind: 'station', target: station, edge: d - station.radius };
    }
  }
  return best;
}

function onPlayingClick(x, y) {
  if (hudHit(x, y)) return;
  const world = screenToWorld(state, x, y);
  const target = findClickedTarget(world.x, world.y);
  if (target) {
    if (dockableNow(state)?.target.id === target.target.id) {
      doDock(dockableNow(state));
    } else {
      plotCourse(state, target.kind, target.target);
      audio.course();
    }
    return;
  }
  plotFreeCourse(state, world.x, world.y);
  audio.course();
}

function doDock(nearest) {
  if (!nearest || state.mode !== 'playing') return;
  const result = dockAt(state, nearest.kind, nearest.target);
  if (!result) return;
  if (state.mode === 'won') {
    audio.win();
    audio.setEngine(0);
    return;
  }
  if (result.kind === 'station') {
    audio.fuel();
  } else if (result.amount > 0) {
    audio.discover();
    if (state.visited.size >= 6 && state.cargo >= GOAL_RESOURCES) {
      notify(state, 'RETURN TO BEACON PRIME', 'All five outer worlds charted · archive ready for transmission', 'win', 5);
    }
  } else {
    audio.dock();
  }
}

function handleDockingInput() {
  const nearest = dockableNow(state);
  if (!nearest) return;
  doDock(nearest);
}

function updateCamera(dt) {
  // The camera may drift 180 px past the sector edge so the Kite never gets
  // pinned against the top of the screen. The surrounding area is deep starfield.
  const margin = 180;
  const targetX = clamp(
    state.ship.x + state.ship.vx * 0.35,
    VIEW_W / 2 - margin,
    state.world.width - VIEW_W / 2 + margin,
  );
  const targetY = clamp(
    state.ship.y + state.ship.vy * 0.35,
    VIEW_H / 2 - margin,
    state.world.height - VIEW_H / 2 + margin,
  );
  const ease = 1 - Math.exp(-4.2 * dt);
  state.camera.x += (targetX - state.camera.x) * ease;
  state.camera.y += (targetY - state.camera.y) * ease;
  state.camera.shake *= Math.pow(0.08, dt);
}

function asteroidAhead(state, nx, ny, range = 130) {
  for (const asteroid of state.world.asteroids) {
    const rx = asteroid.x - state.ship.x;
    const ry = asteroid.y - state.ship.y;
    const ahead = rx * nx + ry * ny;
    if (ahead <= 0 || ahead > range + asteroid.radius) continue;
    const lateral = Math.abs(rx * ny - ry * nx);
    if (lateral < asteroid.radius + 24) return asteroid;
  }
  return null;
}

function autopilot(dt) {
  const course = state.course;
  if (!course) return false;
  const dx = course.x - state.ship.x;
  const dy = course.y - state.ship.y;
  const dist = Math.hypot(dx, dy);
  const target = course.id ? [...state.planets, ...state.stations].find((entry) => entry.id === course.id) : null;

  if (target) {
    const kind = course.kind;
    if (dockableNow(state)?.target.id === target.id) {
      doDock(dockableNow(state));
      return true;
    }
  } else if (dist < 44) {
    state.course = null;
    state.ship.thrust = 0;
    notify(state, 'WAYPOINT REACHED', 'Open-space vector held · manual control returned', 'info', 2.4);
    return false;
  }

  const nx = dist > 0.001 ? dx / dist : 0;
  const ny = dist > 0.001 ? dy / dist : 0;
  const obstacle = asteroidAhead(state, nx, ny, 130);
  let desiredAngle = Math.atan2(dy, dx);
  // Thread past a rock that is dead ahead instead of plowing straight through it.
  if (obstacle) {
    const lateral = (obstacle.x - state.ship.x) * ny - (obstacle.y - state.ship.y) * nx;
    desiredAngle += (lateral > 0 ? -1 : 1) * 0.42;
  }
  const diff = angleDelta(state.ship.angle, desiredAngle);
  state.ship.angle += clamp(diff, -2.4 * dt, 2.4 * dt);
  state.ship.boost = 0;
  // RCS can still point the nose, but with dry tanks the autopilot must not
  // add velocity. Let momentum and drag decide whether the derelict is reachable.
  if (state.fuel <= 0) {
    state.ship.thrust = 0;
    return true;
  }
  let desiredSpeed = Math.min(185, Math.max(14, dist * 0.62));
  if (obstacle) desiredSpeed = Math.min(desiredSpeed, 70);
  const desiredVx = nx * desiredSpeed;
  const desiredVy = ny * desiredSpeed;
  const response = 1 - Math.exp(-1.5 * dt);
  state.ship.vx += (desiredVx - state.ship.vx) * response;
  state.ship.vy += (desiredVy - state.ship.vy) * response;
  state.ship.thrust = 0.52 + Math.abs(diff) * 0.2;
  if (state.fuel <= 0) state.ship.thrust = 0;
  return true;
}

function manualFlight(dt) {
  const up = input.isDown('KeyW', 'ArrowUp');
  const down = input.isDown('KeyS', 'ArrowDown');
  const left = input.isDown('KeyA', 'ArrowLeft');
  const right = input.isDown('KeyD', 'ArrowRight');
  const boosting = input.isDown('ShiftLeft', 'ShiftRight');
  const turn = (right ? 1 : 0) - (left ? 1 : 0);
  if (turn !== 0 || up || down) {
    if (state.course) state.course = null;
  }
  if (turn !== 0) {
    state.ship.angle += turn * 2.25 * dt;
  }
  let thrustInput = 0;
  if (up) thrustInput = 1;
  else if (down) thrustInput = -0.55;
  if (state.fuel <= 0) thrustInput = 0;
  state.ship.thrust = thrustInput;
  state.ship.boost = boosting && up && state.fuel > 0 ? 1 : 0;
  return { up, down, turn, thrustInput, boosting: state.ship.boost > 0 };
}

function updateFlight(dt) {
  const manual = manualFlight(dt);
  const auto = !state.course ? false : autopilot(dt);
  if (!auto) {
    const thrustInput = state.ship.thrust;
    if (Math.abs(thrustInput) > 0.02 && state.fuel > 0) {
      const boosted = manual.boosting;
      const accel = 188 * (boosted ? 2 : 1);
      state.ship.vx += Math.cos(state.ship.angle) * accel * thrustInput * dt;
      state.ship.vy += Math.sin(state.ship.angle) * accel * thrustInput * dt;
      const burn = Math.abs(thrustInput) * 1.55 * (boosted ? 2.2 : 1);
      state.fuel = Math.max(0, state.fuel - burn * dt);
      if (state.fuel === 0) {
        state.ship.thrust = 0;
        state.ship.boost = 0;
        if (!state.lowFuelWarned) {
          state.lowFuelWarned = true;
          notify(state, 'FUEL EXHAUSTED', 'Momentum only · drift toward a derelict or signal lost', 'danger', 5.4);
          audio.warn();
        }
      }
    }
  } else if (state.fuel > 0) {
    const burn = state.ship.thrust * 1.45;
    state.fuel = Math.max(0, state.fuel - burn * dt);
  }
  if (state.fuel < 22 && state.fuel > 0 && !state.lowFuelWarned) {
    state.lowFuelWarned = true;
    notify(state, 'FUEL RESERVE LOW', 'Find a derelict station or return to Beacon Prime', 'danger', 4.4);
    audio.warn();
  }
  if (state.fuel > 34) state.lowFuelWarned = false;

  const speed = Math.hypot(state.ship.vx, state.ship.vy);
  if (speed > 285) {
    state.ship.vx = (state.ship.vx / speed) * 285;
    state.ship.vy = (state.ship.vy / speed) * 285;
  }
  const drag = manual.thrustInput === 0 && !auto ? 0.16 : 0.045;
  const damp = Math.exp(-drag * dt);
  state.ship.vx *= damp;
  state.ship.vy *= damp;
  state.ship.x += state.ship.vx * dt;
  state.ship.y += state.ship.vy * dt;

  const edgePad = 28;
  if (state.ship.x < edgePad) {
    state.ship.x = edgePad;
    state.ship.vx = Math.abs(state.ship.vx) * 0.24;
  }
  if (state.ship.x > state.world.width - edgePad) {
    state.ship.x = state.world.width - edgePad;
    state.ship.vx = -Math.abs(state.ship.vx) * 0.24;
  }
  if (state.ship.y < edgePad) {
    state.ship.y = edgePad;
    state.ship.vy = Math.abs(state.ship.vy) * 0.24;
  }
  if (state.ship.y > state.world.height - edgePad) {
    state.ship.y = state.world.height - edgePad;
    state.ship.vy = -Math.abs(state.ship.vy) * 0.24;
  }

  const hit = checkAsteroidCollisions(state);
  if (hit) {
    audio.warn();
    if (state.mode !== 'playing') {
      audio.loss();
      audio.setEngine(0);
      return;
    }
  }

  if (state.ship.thrust > 0.08 && state.fuel > 0) {
    state.trailTimer += dt;
    const interval = state.ship.boost > 0 ? 0.022 : 0.035;
    while (state.trailTimer > interval) {
      emitTrail(state);
      state.trailTimer -= interval;
    }
  }
  updateCamera(dt);
}

function updateStranded(dt) {
  if (state.fuel > 0) {
    state.strandedTimer = 0;
    state.strandedWarned = false;
    return;
  }
  let nearestEdge = Infinity;
  for (const station of state.stations) {
    nearestEdge = Math.min(nearestEdge, distance(state.ship.x, state.ship.y, station.x, station.y) - station.radius);
  }
  if (nearestEdge <= 290) {
    state.strandedTimer = 0;
    if (!state.strandedWarned) {
      state.strandedWarned = true;
      notify(state, 'DEAD STICK', 'A derelict is within drift range · hold velocity and press E', 'good', 5);
    }
    return;
  }
  state.strandedTimer = (state.strandedTimer ?? 0) + dt;
  if (!state.strandedWarned) {
    state.strandedWarned = true;
    notify(state, 'RESCUE WINDOW CLOSING', 'No station in drift range · signal loss in 7 seconds', 'danger', 6.5);
    audio.warn();
  }
  if (state.strandedTimer > 7) {
    failMission(state, 'Fuel reserves exhausted beyond rescue range.');
    audio.loss();
    audio.setEngine(0);
  }
}

function update(dt) {
  if (state.mode === 'title') {
    state.time += dt * 0.3;
    if (input.consume('Enter') || input.consume('Space')) {
      beginRun(true);
      return;
    }
    if (input.consume('KeyM')) toggleMute();
    for (const click of input.takeClicks()) {
      audio.unlock();
      if (state.ui.start && pointInRect(click.x, click.y, state.ui.start)) beginRun(true);
    }
    audio.setEngine(0);
    return;
  }

  if (state.mode === 'paused') {
    if (input.consume('KeyP') || input.consume('Escape')) {
      state.mode = 'playing';
      audio.click();
      return;
    }
    if (input.consume('KeyR')) {
      restartRun();
      return;
    }
    if (input.consume('KeyM')) toggleMute();
    for (const click of input.takeClicks()) {
      if (state.ui.resume && pointInRect(click.x, click.y, state.ui.resume)) {
        state.mode = 'playing';
        audio.click();
      }
    }
    audio.setEngine(0);
    return;
  }

  if (state.mode === 'won' || state.mode === 'lost') {
    if (input.consume('KeyR') || input.consume('Enter')) {
      restartRun();
      return;
    }
    if (input.consume('KeyM')) toggleMute();
    for (const click of input.takeClicks()) {
      if (state.ui.restart && pointInRect(click.x, click.y, state.ui.restart)) restartRun();
    }
    audio.setEngine(0);
    return;
  }

  if (state.mode !== 'playing') return;

  if (input.consume('KeyP') || input.consume('Escape')) {
    state.mode = 'paused';
    state.ship.thrust = 0;
    audio.click();
    audio.setEngine(0);
    return;
  }
  if (input.consume('KeyR')) {
    restartRun();
    return;
  }
  if (input.consume('KeyM')) toggleMute();
  if (input.consume('KeyE') || input.consume('Space')) handleDockingInput();
  for (const click of input.takeClicks()) onPlayingClick(click.x, click.y);

  state.time += dt;
  updateFlight(dt);
  updateParticles(state, dt);
  updateStranded(dt);
  if (state.mode === 'playing') {
    const nearest = dockableNow(state);
    state.nearest = nearest ? nearest.target.id : null;
    if (nearest && state.course && state.course.id === nearest.target.id) {
      // Autopilot docks on contact; manual pilots press E.
    }
  }
  const engineLevel = state.mode === 'playing' ? 0.2 + Math.max(0, state.ship.thrust) * 0.8 : 0;
  audio.setEngine(engineLevel);
}

function render() {
  renderGame(ctx, state);
}

function frame(now) {
  if (!lastFrame) lastFrame = now;
  const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  update(dt);
  render();
  input.clearPressed();
  window.requestAnimationFrame(frame);
}

if (isShot) {
  state = createShot(shotParam, baseSeed);
  state.muted = false;
  render();
  document.body.classList.add('shot-ready');
  window.__STARLIGHT__ = {
    state,
    render,
    ready: true,
  };
  // Re-render once fonts have settled; the shot remains visually static.
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      render();
      document.body.classList.add('fonts-ready');
    }).catch(() => {});
  }
} else {
  state = createState(baseSeed);
  state.mode = 'title';
  state.time = 0;
  input = createInput(canvas);
  state.ui = {};
  render();
  window.__STARLIGHT__ = {
    get state() {
      return state;
    },
    render,
    start: () => beginRun(true),
  };
  window.addEventListener('resize', () => {
    render();
  });
  window.requestAnimationFrame((now) => {
    lastFrame = now;
    window.requestAnimationFrame(frame);
  });
}
