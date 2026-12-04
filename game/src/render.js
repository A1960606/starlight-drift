// STARLIGHT DRIFT — all visual presentation, drawn into one 1280x800 canvas.
// No images, fonts, or network assets: every star, planet, panel, and glyph is canvas.

import { clamp, mod, TAU } from './rng.js';
import { canDock, dockableNow, fmtNumber, fmtTime, getObjective, gradeComment, nearestContact, GOAL_RESOURCES } from './state.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const BODY = '"Trebuchet MS", "DejaVu Sans", sans-serif';
const DISPLAY = '"Arial Black", "DejaVu Sans", sans-serif';
const MONO = '"DejaVu Sans Mono", "Courier New", monospace';

const C = {
  ink: '#ecf9ff',
  soft: '#a8c4d8',
  mute: '#6f8da8',
  dim: '#45637c',
  cyan: '#6ef7ff',
  blue: '#61aaff',
  teal: '#6ff0c8',
  gold: '#ffd37a',
  amber: '#ffad5c',
  coral: '#ff7c8f',
  green: '#9cffbe',
  panel: 'rgba(4, 13, 27, 0.78)',
  panelSolid: 'rgba(5, 14, 29, 0.94)',
  line: 'rgba(117, 213, 255, 0.22)',
};

export function worldToScreen(state, x, y) {
  return { x: VIEW_W / 2 + (x - state.camera.x), y: VIEW_H / 2 + (y - state.camera.y) };
}

export function screenToWorld(state, x, y) {
  return { x: state.camera.x + x - VIEW_W / 2, y: state.camera.y + y - VIEW_H / 2 };
}

function setFont(ctx, size, weight = 500, family = BODY, style = '') {
  ctx.font = `${style ? `${style} ` : ''}${weight} ${size}px ${family}`;
}

function roundRectPath(ctx, x, y, w, h, r = 10) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawPanel(ctx, x, y, w, h, options = {}) {
  const {
    r = 10,
    fill = C.panel,
    stroke = C.line,
    accent = null,
    brackets = true,
    shadow = false,
  } = options;
  ctx.save();
  if (shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 8;
  }
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  if (accent) {
    const g = ctx.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, accent);
    g.addColorStop(0.35, accent);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    roundRectPath(ctx, x, y, w, h, r);
    ctx.clip();
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(x, y, w, 2);
    ctx.globalAlpha = 1;
  }
  if (brackets) {
    ctx.strokeStyle = 'rgba(133, 240, 255, 0.42)';
    ctx.lineWidth = 1.2;
    const len = Math.min(16, w * 0.06, h * 0.16);
    ctx.beginPath();
    ctx.moveTo(x + 1, y + len);
    ctx.lineTo(x + 1, y + 1);
    ctx.lineTo(x + len, y + 1);
    ctx.moveTo(x + w - len, y + 1);
    ctx.lineTo(x + w - 1, y + 1);
    ctx.lineTo(x + w - 1, y + len);
    ctx.moveTo(x + 1, y + h - len);
    ctx.lineTo(x + 1, y + h - 1);
    ctx.lineTo(x + len, y + h - 1);
    ctx.moveTo(x + w - len, y + h - 1);
    ctx.lineTo(x + w - 1, y + h - 1);
    ctx.lineTo(x + w - 1, y + h - len);
    ctx.stroke();
  }
  ctx.restore();
}

function trackedWidth(ctx, text, tracking) {
  const chars = Array.from(text);
  let width = 0;
  for (const ch of chars) width += ctx.measureText(ch).width + tracking;
  return Math.max(0, width - tracking);
}

function trackedText(ctx, text, x, y, tracking, align = 'left') {
  const total = trackedWidth(ctx, text, tracking);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (const ch of Array.from(text)) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + tracking;
  }
  return total;
}

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi + 1) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${text.slice(0, lo)}…`;
}

function hexA(hex, alpha) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// Keep these in lockstep with hudHit() in main.js. Labels are never allowed to
// sit underneath the HUD; 8 px of breathing room is added around every panel.
const HUD_RECTS = [
  { x: 24, y: 20, w: 356, h: 238 },
  { x: 934, y: 20, w: 322, h: 190 },
  { x: 934, y: 218, w: 322, h: 126 },
  { x: 24, y: 566, w: 500, h: 192 },
  { x: 450, y: 766, w: 500, h: 22 },
];
const LABEL_MARGIN = 8;
let labelFrame = null;

function rectsOverlap(a, b, pad = 0) {
  return a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
}

function beginLabelFrame(state) {
  const blockers = HUD_RECTS.map((r) => ({ ...r }));
  if (state.notification && state.time <= state.notification.until) {
    blockers.push({ x: 408, y: 20, w: 482, h: 54 });
  }
  labelFrame = { placed: [], blockers, state };
}

function labelBlocked(rect, pad = LABEL_MARGIN) {
  if (!labelFrame) return false;
  for (const blocker of labelFrame.blockers) {
    if (rectsOverlap(rect, blocker, pad)) return true;
  }
  return false;
}

function labelOverlapsPlaced(rect) {
  if (!labelFrame) return false;
  for (const other of labelFrame.placed) {
    if (rectsOverlap(rect, other, 4)) return true;
  }
  return false;
}

function clampLabel(rect) {
  return {
    x: clamp(rect.x, LABEL_MARGIN, VIEW_W - rect.w - LABEL_MARGIN),
    y: clamp(rect.y, LABEL_MARGIN, VIEW_H - rect.h - LABEL_MARGIN),
    w: rect.w,
    h: rect.h,
  };
}

/**
 * Place a nameplate around an anchor. Preferred position first, then above /
 * below / left / right, then a small local scan. Returns null only if there is
 * genuinely no visible space left in the viewport.
 */
function placeLabel(anchorX, anchorY, width, height, preferred, radius = 0, gap = 24) {
  const candidates = [];
  const add = (x, y) => candidates.push(clampLabel({ x, y, w: width, h: height }));
  add(preferred.x, preferred.y);
  add(anchorX - width / 2, anchorY - radius - gap - height);
  add(anchorX - width / 2, anchorY + radius + gap);
  add(anchorX - radius - gap - width, anchorY - height / 2);
  add(anchorX + radius + gap, anchorY - height / 2);
  // A few wider offsets handle crowded multi-label corners.
  add(anchorX - width / 2, anchorY - radius - gap * 2 - height);
  add(anchorX - width / 2, anchorY + radius + gap * 2);
  add(anchorX - radius - gap * 2 - width, anchorY - height / 2);
  add(anchorX + radius + gap * 2, anchorY - height / 2);

  let best = null;
  let bestScore = Infinity;
  for (const rect of candidates) {
    if (!labelBlocked(rect) && !labelOverlapsPlaced(rect)) {
      labelFrame?.placed.push(rect);
      return rect;
    }
    const hudPenalty = labelFrame?.blockers.reduce((sum, b) => (rectsOverlap(rect, b, LABEL_MARGIN) ? sum + 1 : sum), 0) ?? 0;
    const labelPenalty = labelFrame?.placed.reduce((sum, b) => (rectsOverlap(rect, b, 4) ? sum + 1 : sum), 0) ?? 0;
    const score = hudPenalty * 100 + labelPenalty * 20 + Math.hypot(rect.x - preferred.x, rect.y - preferred.y);
    if (score < bestScore) {
      bestScore = score;
      best = rect;
    }
  }
  // Last resort: keep the label inside the viewport, prioritizing HUD safety.
  if (best) {
    labelFrame?.placed.push(best);
    return best;
  }
  return null;
}

function drawLabelConnector(ctx, fromX, fromY, rect, accent) {
  const cx = clamp(fromX, rect.x, rect.x + rect.w);
  const cy = clamp(fromY, rect.y, rect.y + rect.h);
  let tx = cx;
  let ty = cy;
  if (fromY < rect.y) {
    ty = rect.y;
  } else if (fromY > rect.y + rect.h) {
    ty = rect.y + rect.h;
  } else if (fromX < rect.x) {
    tx = rect.x;
  } else {
    tx = rect.x + rect.w;
  }
  ctx.save();
  ctx.strokeStyle = hexA(accent, 0.34);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.fillStyle = hexA(accent, 0.7);
  ctx.beginPath();
  ctx.arc(tx, ty, 1.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}


function drawBackground(ctx, state) {
  const cam = state.camera;
  const t = state.time;
  const bg = ctx.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  bg.addColorStop(0, '#02040d');
  bg.addColorStop(0.38, '#051127');
  bg.addColorStop(0.7, '#071a2c');
  bg.addColorStop(1, '#030711');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const glow = ctx.createRadialGradient(VIEW_W * 0.68, VIEW_H * 0.34, 30, VIEW_W * 0.68, VIEW_H * 0.34, 680);
  glow.addColorStop(0, 'rgba(44, 104, 163, 0.2)');
  glow.addColorStop(0.45, 'rgba(52, 34, 107, 0.1)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Wide, soft nebulae drifting at a slower camera rate than the foreground.
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const n of state.world.nebulae) {
    const nx = VIEW_W / 2 + (n.x - cam.x) * 0.44;
    const ny = VIEW_H / 2 + (n.y - cam.y) * 0.44;
    if (nx < -n.radius * 1.4 || nx > VIEW_W + n.radius * 1.4 || ny < -n.radius || ny > VIEW_H + n.radius) continue;
    ctx.save();
    ctx.translate(nx, ny);
    ctx.rotate(n.angle);
    ctx.scale(1, n.squash);
    const [r, g, b, a] = n.color;
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, n.radius);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${a})`);
    grad.addColorStop(0.34, `rgba(${r}, ${g}, ${b}, ${a * 0.55})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, n.radius, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // A faint galactic band anchors the map. An elliptical radial falloff keeps
  // every edge soft, including where the band leaves the viewport.
  ctx.save();
  ctx.translate(VIEW_W * 0.5, VIEW_H * 0.43);
  ctx.rotate(-0.35);
  ctx.scale(1, 0.27);
  const band = ctx.createRadialGradient(0, 0, 0, 0, 0, 640);
  band.addColorStop(0, 'rgba(184, 167, 255, 0.075)');
  band.addColorStop(0.42, 'rgba(92, 133, 203, 0.045)');
  band.addColorStop(0.72, 'rgba(74, 107, 177, 0.018)');
  band.addColorStop(1, 'rgba(74, 107, 177, 0)');
  ctx.fillStyle = band;
  ctx.beginPath();
  ctx.arc(0, 0, 640, 0, TAU);
  ctx.fill();
  ctx.restore();

  for (const layer of state.world.stars) {
    for (const star of layer.stars) {
      const sx = mod(star.x - cam.x * layer.parallax, VIEW_W);
      const sy = mod(star.y - cam.y * layer.parallax, VIEW_H);
      const twinkle = 0.82 + 0.18 * Math.sin(t * 0.85 + star.phase);
      ctx.globalAlpha = star.alpha * twinkle;
      if (star.bright) {
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, star.size * 8);
        g.addColorStop(0, hexA(star.tint, 0.95));
        g.addColorStop(0.18, hexA(star.tint, 0.55));
        g.addColorStop(1, hexA(star.tint, 0));
        ctx.fillStyle = g;
        ctx.fillRect(sx - star.size * 8, sy - star.size * 8, star.size * 16, star.size * 16);
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.7, star.size * 0.55), 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = star.tint;
        ctx.beginPath();
        ctx.arc(sx, sy, star.size, 0, TAU);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // Sparse world-space dust gives motion a readable foreground layer.
  for (const d of state.world.dust) {
    const p = worldToScreen(state, d.x, d.y);
    if (p.x < -20 || p.x > VIEW_W + 20 || p.y < -20 || p.y > VIEW_H + 20) continue;
    ctx.fillStyle = `rgba(167, 222, 255, ${d.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, d.r, 0, TAU);
    ctx.fill();
  }

  // Canvas vignette under the CSS scanlines.
  const vignette = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 250, VIEW_W / 2, VIEW_H / 2, 760);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(0.72, 'rgba(0,0,0,0.08)');
  vignette.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawAsteroids(ctx, state) {
  for (const a of state.world.asteroids) {
    const p = worldToScreen(state, a.x, a.y);
    if (p.x < -50 || p.x > VIEW_W + 50 || p.y < -50 || p.y > VIEW_H + 50) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a.rotation + state.time * a.spin * 0.012);
    ctx.beginPath();
    const pts = a.points;
    for (let i = 0; i < pts.length; i++) {
      const x = pts[i][0];
      const y = pts[i][1];
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(-a.radius, -a.radius, a.radius, a.radius);
    const base = Math.round(80 * a.shade);
    g.addColorStop(0, `rgb(${base + 22}, ${base + 28}, ${base + 43})`);
    g.addColorStop(0.55, `rgb(${base}, ${base + 5}, ${base + 16})`);
    g.addColorStop(1, `rgb(${Math.round(base * 0.52)}, ${Math.round(base * 0.56)}, ${Math.round(base * 0.7)})`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(168, 207, 235, 0.14)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = 'rgba(8, 13, 22, 0.48)';
    ctx.beginPath();
    ctx.arc(a.crater[0] * a.radius, a.crater[1] * a.radius, a.crater[2] * a.radius, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(201, 227, 248, 0.12)';
    ctx.beginPath();
    ctx.arc(a.crater[0] * a.radius - 0.7, a.crater[1] * a.radius - 0.7, a.crater[2] * a.radius * 0.55, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawStation(ctx, state, station) {
  const p = worldToScreen(state, station.x, station.y);
  if (p.x < -130 || p.x > VIEW_W + 130 || p.y < -130 || p.y > VIEW_H + 130) return;
  const t = state.time;
  const blink = 0.5 + 0.5 * Math.sin(t * 2.6 + station.x * 0.01);
  ctx.save();
  ctx.translate(p.x, p.y);
  const aura = ctx.createRadialGradient(0, 0, 10, 0, 0, 96);
  aura.addColorStop(0, 'rgba(91, 236, 196, 0.14)');
  aura.addColorStop(1, 'rgba(91, 236, 196, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.rotate(station.rotation + t * 0.035);
  // Solar wings.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(38, 0);
    ctx.fillStyle = 'rgba(26, 48, 69, 0.96)';
    ctx.strokeStyle = 'rgba(121, 186, 218, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(0, -11, 34, 22);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(96, 196, 231, 0.28)';
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 8.2, -10);
      ctx.lineTo(i * 8.2, 10);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(34, 0);
    ctx.stroke();
    ctx.restore();
  }
  // Central wheel and broken spokes.
  ctx.strokeStyle = 'rgba(139, 178, 201, 0.72)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 25, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(76, 109, 134, 0.65)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const len = i === 4 ? 15 : 24;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 7, Math.sin(a) * 7);
    ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  const hub = ctx.createRadialGradient(-5, -7, 1, 0, 0, 15);
  hub.addColorStop(0, '#c2d6df');
  hub.addColorStop(0.45, '#67808f');
  hub.addColorStop(1, '#1b2a37');
  ctx.fillStyle = hub;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(228, 246, 255, 0.55)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Antenna and fuel hitch.
  ctx.strokeStyle = 'rgba(141, 204, 223, 0.55)';
  ctx.beginPath();
  ctx.moveTo(10, -12);
  ctx.lineTo(24, -42);
  ctx.stroke();
  ctx.fillStyle = blink > 0.65 ? C.coral : 'rgba(255, 109, 122, 0.22)';
  ctx.beginPath();
  ctx.arc(24, -43, 2.4, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(111, 244, 201, 0.92)';
  ctx.beginPath();
  ctx.arc(-10, 7, 2, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Derelict designation plaque. Laid out in screen space so it can dodge the
  // HUD and every other nameplate in the frame. Skipped when the station is
  // mostly off-canvas or anchored under a HUD panel — clamping the plaque back
  // would land it on the HUD or on the station art.
  if (p.x < -40 || p.x > VIEW_W + 40 || p.y < -40 || p.y > VIEW_H + 40) return;
  for (const blocker of labelFrame?.blockers ?? []) {
    if (p.x > blocker.x - LABEL_MARGIN && p.x < blocker.x + blocker.w + LABEL_MARGIN && p.y > blocker.y - LABEL_MARGIN && p.y < blocker.y + blocker.h + LABEL_MARGIN) {
      return;
    }
  }
  const w = 174;
  const h = 41;
  const rect = placeLabel(p.x, p.y, w, h, { x: p.x - w / 2, y: p.y + 48 }, 30, 20);
  if (!rect) return;
  drawLabelConnector(ctx, p.x, p.y + 30, rect, C.teal);
  drawPanel(ctx, rect.x, rect.y, w, h, { r: 7, fill: 'rgba(3, 10, 19, 0.82)', stroke: 'rgba(102, 201, 178, 0.28)', brackets: false });
  setFont(ctx, 10.5, 700, MONO);
  ctx.fillStyle = C.teal;
  ctx.fillText(station.name.toUpperCase(), rect.x + 10, rect.y + 15);
  setFont(ctx, 8.5, 500, MONO);
  ctx.fillStyle = C.mute;
  ctx.fillText(`${station.code}  ·  DERELICT FUEL CACHE`, rect.x + 10, rect.y + 29);
  ctx.fillStyle = C.teal;
  ctx.beginPath();
  ctx.arc(rect.x + w - 12, rect.y + 13, 2.2, 0, TAU);
  ctx.fill();
}

function drawPlanetRing(ctx, planet, front) {
  const r = planet.radius;
  ctx.save();
  ctx.rotate(planet.ringTilt ?? -0.3);
  ctx.scale(1, 0.34);
  const grad = ctx.createLinearGradient(-r * 2, 0, r * 2, 0);
  grad.addColorStop(0, hexA(planet.accent, 0.05));
  grad.addColorStop(0.2, hexA(planet.accent, 0.44));
  grad.addColorStop(0.5, hexA(planet.accent, 0.18));
  grad.addColorStop(0.78, hexA(planet.accent, 0.5));
  grad.addColorStop(1, hexA(planet.accent, 0.05));
  ctx.strokeStyle = grad;
  ctx.globalAlpha = front ? 0.72 : 0.55;
  ctx.lineWidth = r * 0.12;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.72, front ? 0 : Math.PI, front ? Math.PI : TAU);
  ctx.stroke();
  ctx.strokeStyle = hexA(planet.accent, 0.24);
  ctx.lineWidth = r * 0.022;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.94, front ? 0 : Math.PI, front ? Math.PI : TAU);
  ctx.stroke();
  ctx.restore();
}

function drawPlanetSurface(ctx, planet) {
  const r = planet.radius;
  const f = planet.features;
  const c = planet.colors;
  ctx.save();
  ctx.rotate(planet.rotation + 0.06);
  if (planet.kind === 'terran') {
    for (const b of f.blobs) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot);
      ctx.fillStyle = b.tone > 0 ? 'rgba(112, 231, 151, 0.56)' : 'rgba(35, 148, 125, 0.5)';
      ctx.beginPath();
      ctx.ellipse(0, 0, b.rx, b.ry, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 5; i++) {
      const yy = -r * 0.58 + i * r * 0.27;
      ctx.strokeStyle = `rgba(238, 255, 245, ${0.09 + i * 0.012})`;
      ctx.lineWidth = r * 0.035;
      ctx.beginPath();
      ctx.ellipse(-r * 0.06, yy, r * 0.88, r * 0.1, -0.12, 0, Math.PI * 1.3);
      ctx.stroke();
    }
  } else if (planet.kind === 'lava') {
    // Soft atmospheric bands: vertical gradients fade each band to zero alpha,
    // so the surface reads as blended haze rather than hard oval stripes.
    for (let i = 0; i < 6; i++) {
      const yy = -r * 0.64 + i * r * 0.255;
      const half = r * (0.15 + (i % 3) * 0.018);
      const warm = i % 2 === 0;
      const tint = warm ? '255, 172, 96' : '68, 14, 31';
      const band = ctx.createLinearGradient(0, yy - half, 0, yy + half);
      band.addColorStop(0, `rgba(${tint}, 0)`);
      band.addColorStop(0.36, `rgba(${tint}, ${warm ? 0.12 : 0.2})`);
      band.addColorStop(0.64, `rgba(${tint}, ${warm ? 0.17 : 0.24})`);
      band.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.fillStyle = band;
      ctx.beginPath();
      ctx.ellipse(Math.sin(i * 1.7) * r * 0.045, yy, r * 0.94, half, 0.03, 0, TAU);
      ctx.fill();
    }
    const thermal = ctx.createRadialGradient(-r * 0.3, -r * 0.1, 0, -r * 0.3, -r * 0.1, r * 0.74);
    thermal.addColorStop(0, 'rgba(255, 183, 105, 0.1)');
    thermal.addColorStop(0.55, 'rgba(255, 129, 73, 0.05)');
    thermal.addColorStop(1, 'rgba(255, 129, 73, 0)');
    ctx.fillStyle = thermal;
    ctx.fillRect(-r, -r, r * 2, r * 2);
  } else if (planet.kind === 'ice') {
    for (const crater of f.craters) {
      ctx.fillStyle = 'rgba(243, 253, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(crater.x, crater.y, crater.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226, 249, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(crater.x - 0.8, crater.y - 0.8, crater.r * 0.8, Math.PI * 0.9, Math.PI * 1.7);
      ctx.stroke();
    }
    for (const crack of f.cracks) {
      ctx.strokeStyle = `rgba(85, 177, 212, ${crack.alpha * 0.5})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(crack.x1, crack.y1);
      ctx.quadraticCurveTo(crack.x1 + crack.bend, (crack.y1 + crack.y2) / 2, crack.x2, crack.y2);
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const yy = -r * 0.4 + i * r * 0.28;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = r * 0.03;
      ctx.beginPath();
      ctx.ellipse(0, yy, r * 0.86, r * 0.09, 0, 0, Math.PI * 1.4);
      ctx.stroke();
    }
  } else if (planet.kind === 'crystal') {
    ctx.strokeStyle = 'rgba(214, 176, 255, 0.3)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + 0.2;
      const inner = r * (0.14 + (i % 3) * 0.1);
      const outer = r * (0.7 + (i % 4) * 0.05);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a + 0.12) * outer, Math.sin(a + 0.12) * outer);
      ctx.stroke();
    }
    for (const b of f.blobs.slice(0, 5)) {
      ctx.fillStyle = b.tone > 0 ? 'rgba(167, 126, 255, 0.25)' : 'rgba(85, 54, 150, 0.24)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx * 0.6, b.ry * 0.8, b.rot, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 12; i++) {
      const m = f.marks[i % f.marks.length];
      ctx.fillStyle = 'rgba(237, 219, 255, 0.4)';
      ctx.fillRect(m.x, m.y, 1.2, 1.2);
    }
  } else if (planet.kind === 'ocean') {
    for (let i = 0; i < 5; i++) {
      const yy = -r * 0.55 + i * r * 0.26;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(25, 139, 166, 0.24)' : 'rgba(115, 249, 234, 0.08)';
      ctx.beginPath();
      ctx.ellipse(0, yy, r * 0.92, r * 0.075, 0, 0, TAU);
      ctx.fill();
    }
    for (const b of f.blobs.slice(0, 5)) {
      ctx.fillStyle = 'rgba(102, 232, 201, 0.28)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, b.rx * 0.42, b.ry * 0.5, b.rot, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = 'rgba(213, 255, 255, 0.18)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(r * 0.24, -r * 0.1, r * (0.22 + i * 0.09), 0.2, 1.5);
      ctx.stroke();
    }
  } else {
    // Beacon Prime: a warm old world with a lattice of city lights.
    for (let i = 0; i < 5; i++) {
      const yy = -r * 0.56 + i * r * 0.28;
      ctx.strokeStyle = 'rgba(255, 234, 188, 0.08)';
      ctx.lineWidth = r * 0.06;
      ctx.beginPath();
      ctx.ellipse(0, yy, r * 0.87, r * 0.08, 0, 0, TAU);
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const m = f.marks[i % f.marks.length];
      ctx.strokeStyle = 'rgba(255, 225, 157, 0.22)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(m.x + Math.cos(m.angle) * m.len, m.y + Math.sin(m.angle) * m.len);
      ctx.stroke();
    }
    ctx.shadowColor = C.gold;
    ctx.shadowBlur = 6;
    for (const l of f.lights) {
      ctx.fillStyle = `rgba(255, 215, 130, ${l.a * 0.72})`;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r * 0.7, 0, TAU);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  for (const crater of f.craters) {
    if (planet.kind === 'crystal') {
      ctx.fillStyle = `rgba(8, 4, 20, ${0.18 + crater.depth * 0.25})`;
      ctx.beginPath();
      ctx.arc(crater.x, crater.y, crater.r * 0.65, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawPlanetSprite(ctx, state, planet, sx, sy, options = {}) {
  const { scale = 1, label = true, time = state.time } = options;
  const r = planet.radius;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(scale, scale);

  const auraR = r * 1.55;
  const aura = ctx.createRadialGradient(0, 0, r * 0.88, 0, 0, auraR);
  aura.addColorStop(0, hexA(planet.accent, 0.16));
  aura.addColorStop(0.52, hexA(planet.accent, 0.055));
  aura.addColorStop(1, hexA(planet.accent, 0));
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, auraR, 0, TAU);
  ctx.fill();

  if (planet.ring) drawPlanetRing(ctx, planet, false);

  const sphere = ctx.createRadialGradient(-r * 0.34, -r * 0.4, r * 0.06, 0, 0, r * 1.13);
  sphere.addColorStop(0, planet.colors[0]);
  sphere.addColorStop(0.28, planet.colors[1]);
  sphere.addColorStop(0.72, planet.colors[2]);
  sphere.addColorStop(1, planet.colors[3]);
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.clip();
  drawPlanetSurface(ctx, planet);

  const shade = ctx.createLinearGradient(-r * 0.15, -r * 0.3, r * 1.1, r * 0.5);
  shade.addColorStop(0, 'rgba(0, 3, 13, 0)');
  shade.addColorStop(0.5, 'rgba(0, 3, 13, 0.12)');
  shade.addColorStop(0.8, 'rgba(1, 4, 14, 0.56)');
  shade.addColorStop(1, 'rgba(1, 4, 14, 0.88)');
  ctx.fillStyle = shade;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  const spec = ctx.createRadialGradient(-r * 0.4, -r * 0.48, 1, -r * 0.4, -r * 0.48, r * 0.62);
  spec.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  spec.addColorStop(0.34, 'rgba(255, 255, 255, 0.05)');
  spec.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = spec;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  ctx.strokeStyle = hexA(planet.accent, 0.72);
  ctx.lineWidth = 1.25;
  ctx.shadowColor = planet.accent;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, 0, TAU);
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (planet.ring) drawPlanetRing(ctx, planet, true);

  for (const moon of planet.moons) {
    const a = moon.a + time * moon.speed;
    const mx = Math.cos(a) * moon.d;
    const my = Math.sin(a) * moon.d * 0.44;
    const mg = ctx.createRadialGradient(mx - 3, my - 3, 1, mx, my, moon.r);
    mg.addColorStop(0, '#f5fbff');
    mg.addColorStop(0.55, '#9ab1c4');
    mg.addColorStop(1, '#364b62');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, moon.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(230, 247, 255, 0.28)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(mx, my, moon.d * 0.55, -0.2, Math.PI + 0.9);
    ctx.stroke();
  }
  ctx.restore();

  if (label) drawPlanetLabel(ctx, state, planet, sx, sy, scale);
}

function drawPlanetLabel(ctx, state, planet, sx, sy, scale = 1) {
  const r = planet.radius * scale;
  const remaining = planet.remaining ?? planet.amount;
  // Skip labels for worlds whose anchor is well outside the viewport — clamping
  // those back on-screen would park them on top of the HUD panels.
  const margin = r + 40;
  if (sx < -margin || sx > VIEW_W + margin || sy < -margin || sy > VIEW_H + margin) return;
  // A world mostly past the right/bottom edge, or anchored under a HUD panel,
  // has no honest place for a nameplate — skipping beats clamping it onto the
  // panel or onto its own sprite.
  if (sx - r * 0.6 < 0 || sx + r * 0.6 > VIEW_W || sy - r * 0.6 < 0 || sy + r * 0.6 > VIEW_H) return;
  for (const blocker of labelFrame?.blockers ?? []) {
    if (sx > blocker.x - LABEL_MARGIN && sx < blocker.x + blocker.w + LABEL_MARGIN && sy > blocker.y - LABEL_MARGIN && sy < blocker.y + blocker.h + LABEL_MARGIN) {
      return;
    }
  }
  const width = 216;
  const height = 47;
  const preferred = { x: sx - width / 2, y: sy + r + 26 };
  const rect = placeLabel(sx, sy, width, height, preferred, r, 26);
  if (!rect) return;
  const dep = remaining <= 0;
  const home = planet.id === 'beacon';
  const accent = home ? C.teal : dep ? C.mute : planet.accent;
  const dx = rect.x + rect.w / 2 - sx;
  const dy = rect.y + rect.h / 2 - sy;
  const d = Math.max(1, Math.hypot(dx, dy));
  drawLabelConnector(ctx, sx + (dx / d) * (r + 4), sy + (dy / d) * (r + 4), rect, accent);
  ctx.save();
  drawPanel(ctx, rect.x, rect.y, width, height, {
    r: 7,
    fill: 'rgba(3, 10, 22, 0.84)',
    stroke: hexA(accent, 0.34),
    brackets: false,
  });
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(rect.x + 12, rect.y + 12);
  ctx.lineTo(rect.x + 18, rect.y + 15);
  ctx.lineTo(rect.x + 12, rect.y + 18);
  ctx.lineTo(rect.x + 6, rect.y + 15);
  ctx.closePath();
  ctx.fill();
  setFont(ctx, 10, 700, MONO);
  ctx.fillStyle = home || !dep ? C.ink : C.mute;
  trackedText(ctx, planet.name.toUpperCase(), rect.x + 26, rect.y + 18, 0.8);
  setFont(ctx, 8.5, 500, MONO);
  ctx.fillStyle = home ? C.teal : C.mute;
  ctx.fillText(home ? 'HOME PORT' : dep ? 'DEPOSIT RECOVERED' : planet.resource.toUpperCase(), rect.x + 26, rect.y + 33);
  if (!home) {
    setFont(ctx, 9.5, 700, MONO);
    ctx.textAlign = 'right';
    ctx.fillStyle = accent;
    ctx.fillText(dep ? '0 u' : `${remaining} u`, rect.x + width - 12, rect.y + 33);
    ctx.textAlign = 'left';
  }
  if (planet.visited) {
    ctx.fillStyle = C.teal;
    ctx.beginPath();
    ctx.arc(rect.x + width - 12, rect.y + 13, 2.2, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawCourse(ctx, state) {
  if (!state.course) return;
  const ship = worldToScreen(state, state.ship.x, state.ship.y);
  const dest = worldToScreen(state, state.course.x, state.course.y);
  const target = state.course.id
    ? [...state.planets, ...state.stations].find((x) => x.id === state.course.id)
    : null;
  const radius = (target?.radius ?? 0) + (state.course.kind === 'planet' ? 26 : 18);
  const dx = dest.x - ship.x;
  const dy = dest.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const nx = dist > 0.01 ? dx / dist : 1;
  const ny = dist > 0.01 ? dy / dist : 0;
  const onScreen = dest.x > 20 && dest.x < VIEW_W - 20 && dest.y > 20 && dest.y < VIEW_H - 20;
  const endX = onScreen && radius > 0 ? dest.x - nx * (radius + 3) : dest.x;
  const endY = onScreen && radius > 0 ? dest.y - ny * (radius + 3) : dest.y;
  const lineLen = Math.max(1, Math.hypot(endX - ship.x, endY - ship.y));

  ctx.save();
  // A wide, low-alpha underglow makes the route read as a light bridge rather
  // than a hairline. The core is a cyan-to-gold gradient with animated dashes.
  const grad = ctx.createLinearGradient(ship.x, ship.y, endX, endY);
  grad.addColorStop(0, 'rgba(110, 247, 255, 0.25)');
  grad.addColorStop(0.35, 'rgba(104, 242, 255, 0.58)');
  grad.addColorStop(0.72, 'rgba(171, 240, 220, 0.78)');
  grad.addColorStop(1, 'rgba(255, 211, 122, 0.96)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 7;
  ctx.globalAlpha = 0.14;
  ctx.shadowColor = 'rgba(86, 234, 255, 0.75)';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2.5;
  ctx.shadowBlur = 9;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 255, 245, 0.82)';
  ctx.lineWidth = 0.9;
  ctx.setLineDash([4, 14]);
  ctx.lineDashOffset = -state.time * 34;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(endX, endY);
  ctx.stroke();
  ctx.setLineDash([]);

  // A courier light runs the lane toward the lock ring.
  const pulseT = ((state.time * 0.17) % 1.1);
  if (pulseT <= 1) {
    const px = ship.x + (endX - ship.x) * pulseT;
    const py = ship.y + (endY - ship.y) * pulseT;
    const dot = ctx.createRadialGradient(px, py, 0, px, py, 13);
    dot.addColorStop(0, 'rgba(255, 255, 246, 0.98)');
    dot.addColorStop(0.18, 'rgba(255, 220, 139, 0.88)');
    dot.addColorStop(0.52, 'rgba(99, 242, 255, 0.32)');
    dot.addColorStop(1, 'rgba(99, 242, 255, 0)');
    ctx.fillStyle = dot;
    ctx.fillRect(px - 13, py - 13, 26, 26);
    ctx.fillStyle = '#fff8de';
    ctx.beginPath();
    ctx.arc(px, py, 2.1, 0, TAU);
    ctx.fill();
  }

  if (radius > 0) {
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.6);
    ctx.strokeStyle = `rgba(255, 211, 122, ${0.4 + pulse * 0.35})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([9, 9]);
    ctx.lineDashOffset = state.time * 14;
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, radius + 2 + pulse * 3, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const rr = radius + 10 + pulse * 4;
      ctx.beginPath();
      ctx.moveTo(dest.x + Math.cos(a) * rr, dest.y + Math.sin(a) * rr);
      ctx.lineTo(dest.x + Math.cos(a + 0.22) * (rr + 9), dest.y + Math.sin(a + 0.22) * (rr + 9));
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = 'rgba(255, 211, 122, 0.85)';
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, 8, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(dest.x - 13, dest.y);
    ctx.lineTo(dest.x + 13, dest.y);
    ctx.moveTo(dest.x, dest.y - 13);
    ctx.lineTo(dest.x, dest.y + 13);
    ctx.stroke();
  }

  // Off-screen lock: pin a range arrow to the viewport edge.
  if (!onScreen && lineLen > 1) {
    const midX = VIEW_W / 2;
    const midY = VIEW_H / 2;
    const vx = dest.x - midX;
    const vy = dest.y - midY;
    let t = Infinity;
    if (Math.abs(vx) > 0.001) t = Math.min(t, ((vx > 0 ? VIEW_W - 86 : 86) - midX) / vx);
    if (Math.abs(vy) > 0.001) t = Math.min(t, ((vy > 0 ? VIEW_H - 86 : 86) - midY) / vy);
    if (!Number.isFinite(t)) t = 0.4;
    const ax = midX + vx * t;
    const ay = midY + vy * t;
    const ang = Math.atan2(dest.y - midY, dest.x - midX);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.fillStyle = 'rgba(255, 211, 122, 0.95)';
    ctx.shadowColor = C.gold;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, -7);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    const name = target ? target.name.split(' ')[0].toUpperCase() : 'WAYPOINT';
    const label = `${name} · ${fmtNumber(Math.round(dist))} KM`;
    setFont(ctx, 8.5, 700, MONO);
    const tw = ctx.measureText(label).width;
    const bw = tw + 24;
    const bh = 22;
    const inwardX = Math.cos(ang);
    const inwardY = Math.sin(ang);
    const bx = clamp(ax - inwardX * 48 - bw / 2, 16, VIEW_W - bw - 16);
    const by = clamp(ay - inwardY * 48 - bh / 2, 16, VIEW_H - bh - 16);
    drawPanel(ctx, bx, by, bw, bh, { r: 11, fill: 'rgba(4, 14, 27, 0.9)', stroke: 'rgba(255, 211, 122, 0.42)', brackets: false });
    ctx.fillStyle = C.gold;
    ctx.textAlign = 'center';
    ctx.fillText(label, bx + bw / 2, by + 15);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawEffects(ctx, state) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const ring of state.rings) {
    const a = clamp(ring.life / ring.maxLife, 0, 1);
    ctx.strokeStyle = hexA(ring.color, a * 0.4);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(worldToScreen(state, ring.x, ring.y).x, worldToScreen(state, ring.x, ring.y).y, ring.radius, 0, TAU);
    ctx.stroke();
  }
  for (const p of state.trail) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    const s = worldToScreen(state, p.x, p.y);
    ctx.globalAlpha = a * 0.58;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size * a, 0, TAU);
    ctx.fill();
  }
  for (const p of state.sparks) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    const s = worldToScreen(state, p.x, p.y);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(s.x, s.y, p.size * a, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawShip(ctx, state, scale = 1.3) {
  const p = worldToScreen(state, state.ship.x, state.ship.y);
  const t = state.time;
  const thrust = state.ship.thrust;
  const boost = state.ship.boost > 0 ? 1 : 0;
  ctx.save();
  // Short velocity vector: a 0.35 s lookahead that makes momentum legible.
  const vx = state.ship.vx * 0.35;
  const vy = state.ship.vy * 0.35;
  const vLen = Math.hypot(vx, vy);
  if (vLen > 8) {
    const ux = vx / vLen;
    const uy = vy / vLen;
    const startX = p.x + ux * 24;
    const startY = p.y + uy * 24;
    const endX = p.x + vx;
    const endY = p.y + vy;
    const vg = ctx.createLinearGradient(startX, startY, endX, endY);
    vg.addColorStop(0, 'rgba(110, 247, 255, 0.5)');
    vg.addColorStop(0.62, 'rgba(255, 211, 122, 0.3)');
    vg.addColorStop(1, 'rgba(255, 211, 122, 0)');
    ctx.strokeStyle = vg;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 226, 158, 0.82)';
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(endX - ux * 7 - uy * 3.2, endY - uy * 7 + ux * 3.2);
    ctx.lineTo(endX - ux * 7 + uy * 3.2, endY - uy * 7 - ux * 3.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.translate(p.x, p.y);
  // Target halo.
  ctx.strokeStyle = 'rgba(110, 247, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 11]);
  ctx.lineDashOffset = -t * 8;
  ctx.beginPath();
  ctx.arc(0, 0, 43, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  const flash = 0.72 + 0.28 * Math.sin(t * 18);
  ctx.shadowColor = boost ? 'rgba(255, 204, 116, 0.95)' : 'rgba(83, 238, 255, 0.75)';
  ctx.shadowBlur = 24 + boost * 18;
  ctx.fillStyle = boost ? 'rgba(255, 205, 118, 0.18)' : 'rgba(83, 238, 255, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, 27 + boost * 3, 0, TAU);
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.rotate(state.ship.angle);
  ctx.scale(scale, scale);

  if (thrust > 0.02) {
    const flameLen = 40 + flash * 9 + boost * 18;
    const flame = ctx.createLinearGradient(-14, 0, -flameLen, 0);
    flame.addColorStop(0, `rgba(255, 255, 235, ${0.95 * thrust})`);
    flame.addColorStop(0.22, `rgba(255, 201, 112, ${0.88 * thrust})`);
    flame.addColorStop(0.58, `rgba(255, 137, 88, ${(0.5 + boost * 0.2) * thrust})`);
    flame.addColorStop(1, 'rgba(91, 239, 255, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-12, -6.4 - boost * 1.5);
    ctx.quadraticCurveTo(-27 - flash * 7 - boost * 12, 0, -12, 6.4 + boost * 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255, 237, 166, ${(0.72 + boost * 0.15) * thrust})`;
    ctx.beginPath();
    ctx.moveTo(-13, -2.5);
    ctx.lineTo(-25 - flash * 4 - boost * 9, 0);
    ctx.lineTo(-13, 2.5);
    ctx.closePath();
    ctx.fill();
    if (boost) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.7 * thrust})`;
      ctx.beginPath();
      ctx.ellipse(-18, 0, 9 + flash * 4, 2.2, 0, 0, TAU);
      ctx.fill();
    }
  }
  // Fins and hull.
  const hull = ctx.createLinearGradient(-14, -10, 21, 9);
  hull.addColorStop(0, '#1e5f82');
  hull.addColorStop(0.45, '#dffbff');
  hull.addColorStop(0.72, '#78d9ed');
  hull.addColorStop(1, '#174a6e');
  ctx.fillStyle = hull;
  ctx.strokeStyle = 'rgba(232, 254, 255, 0.95)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(23, 0);
  ctx.lineTo(1, -8);
  ctx.lineTo(-11, -12);
  ctx.lineTo(-8, -3);
  ctx.lineTo(-13, 0);
  ctx.lineTo(-8, 3);
  ctx.lineTo(-11, 12);
  ctx.lineTo(1, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Cyan wing accents.
  ctx.fillStyle = 'rgba(81, 230, 255, 0.9)';
  ctx.beginPath();
  ctx.moveTo(4, -7.5);
  ctx.lineTo(-7, -10.5);
  ctx.lineTo(-4, -4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, 7.5);
  ctx.lineTo(-7, 10.5);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  // Cockpit and amber stripe.
  ctx.fillStyle = 'rgba(7, 28, 48, 0.9)';
  ctx.beginPath();
  ctx.ellipse(5, 0, 6.2, 3.1, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(117, 250, 255, 0.92)';
  ctx.beginPath();
  ctx.ellipse(6, -0.5, 3.6, 1.5, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = C.gold;
  ctx.fillRect(-4.5, -1.2, 7, 2.4);
  // Engine core.
  ctx.fillStyle = `rgba(255, 205, 112, ${0.55 + flash * 0.35})`;
  ctx.beginPath();
  ctx.arc(-11, 0, 2.7, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawShipLabel(ctx, state) {
  const p = worldToScreen(state, state.ship.x, state.ship.y);
  const w = 102;
  const h = 18;
  const rect = placeLabel(p.x, p.y, w, h, { x: p.x - w / 2, y: p.y + 48 }, 36, 12);
  if (!rect) return;
  ctx.save();
  roundRectPath(ctx, rect.x, rect.y, w, h, 4);
  ctx.fillStyle = 'rgba(3, 12, 23, 0.62)';
  ctx.fill();
  ctx.fillStyle = 'rgba(110, 247, 255, 0.7)';
  ctx.beginPath();
  ctx.arc(rect.x + 8, rect.y + 9, 1.5, 0, TAU);
  ctx.fill();
  setFont(ctx, 7.5, 700, MONO);
  ctx.fillStyle = 'rgba(205, 244, 255, 0.76)';
  ctx.textAlign = 'center';
  ctx.fillText('SCOUT // KITE', rect.x + w / 2 + 4, rect.y + 12);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawDockInvite(ctx, state) {
  const dock = dockableNow(state);
  if (!dock) return;
  const p = worldToScreen(state, state.ship.x, state.ship.y);
  const target = worldToScreen(state, dock.target.x, dock.target.y);
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 4.2);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 211, 122, ${0.55 + pulse * 0.35})`;
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 5]);
  ctx.lineDashOffset = -state.time * 18;
  ctx.beginPath();
  ctx.arc(target.x, target.y, dock.target.radius + 14 + pulse * 5, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255, 211, 122, ${0.4 + pulse * 0.4})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 34 + pulse * 5, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  const w = 92;
  const h = 24;
  const bx = clamp(p.x - w / 2, 20, VIEW_W - w - 20);
  const by = clamp(p.y - 76, 20, VIEW_H - h - 20);
  drawPanel(ctx, bx, by, w, h, { r: 12, fill: 'rgba(5, 15, 26, 0.92)', stroke: 'rgba(255, 211, 122, 0.68)', brackets: false, shadow: true });
  setFont(ctx, 9.5, 700, MONO);
  ctx.fillStyle = C.gold;
  ctx.textAlign = 'center';
  ctx.fillText('E — DOCK', bx + w / 2, by + 16);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawWorldScene(ctx, state) {
  beginLabelFrame(state);
  drawBackground(ctx, state);
  drawAsteroids(ctx, state);
  for (const station of state.stations) drawStation(ctx, state, station);
  for (const planet of state.planets) {
    const p = worldToScreen(state, planet.x, planet.y);
    if (p.x < -220 || p.x > VIEW_W + 220 || p.y < -220 || p.y > VIEW_H + 220) continue;
    drawPlanetSprite(ctx, state, planet, p.x, p.y);
  }
  drawCourse(ctx, state);
  drawEffects(ctx, state);
  drawShip(ctx, state, 1.3);
  drawShipLabel(ctx, state);
  drawDockInvite(ctx, state);
}

function drawFuelBar(ctx, x, y, w, h, fuel, max) {
  const ratio = clamp(fuel / max, 0, 1);
  const low = ratio < 0.24;
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(8, 23, 39, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(145, 218, 245, 0.19)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const fill = ctx.createLinearGradient(x, y, x + w, y);
  if (low) {
    fill.addColorStop(0, '#ff707f');
    fill.addColorStop(1, '#ffb35f');
  } else {
    fill.addColorStop(0, '#65e8ff');
    fill.addColorStop(0.55, '#6ff0c8');
    fill.addColorStop(1, '#ffd37a');
  }
  if (ratio > 0) {
    roundRectPath(ctx, x + 2, y + 2, Math.max(3, (w - 4) * ratio), h - 4, (h - 4) / 2);
    ctx.fillStyle = fill;
    ctx.shadowColor = low ? C.coral : C.cyan;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  for (let i = 1; i < 10; i++) {
    const xx = x + (w / 10) * i;
    ctx.strokeStyle = 'rgba(2, 12, 24, 0.38)';
    ctx.beginPath();
    ctx.moveTo(xx, y + 1);
    ctx.lineTo(xx, y + h - 1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHullBar(ctx, x, y, w, h, hull, max, time) {
  const ratio = clamp(hull / max, 0, 1);
  const low = ratio < 0.3;
  const flash = 0.55 + 0.45 * Math.sin(time * 10);
  ctx.save();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = 'rgba(8, 23, 39, 0.96)';
  ctx.fill();
  ctx.strokeStyle = low ? `rgba(255, 111, 127, ${0.3 + flash * 0.5})` : 'rgba(145, 218, 245, 0.19)';
  ctx.lineWidth = low ? 1.3 : 1;
  ctx.stroke();
  const fill = ctx.createLinearGradient(x, y, x + w, y);
  if (low) {
    fill.addColorStop(0, `rgba(255, 84, 101, ${0.65 + flash * 0.35})`);
    fill.addColorStop(0.6, `rgba(255, 137, 91, ${0.75 + flash * 0.25})`);
    fill.addColorStop(1, `rgba(255, 185, 107, ${0.8 + flash * 0.2})`);
  } else {
    fill.addColorStop(0, '#7bf0d0');
    fill.addColorStop(0.58, '#65e8ff');
    fill.addColorStop(1, '#ffd37a');
  }
  if (ratio > 0) {
    roundRectPath(ctx, x + 2, y + 2, Math.max(3, (w - 4) * ratio), h - 4, (h - 4) / 2);
    ctx.fillStyle = fill;
    ctx.shadowColor = low ? C.coral : C.teal;
    ctx.shadowBlur = low ? 14 * flash : 8;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  for (let i = 1; i < 10; i++) {
    const xx = x + (w / 10) * i;
    ctx.strokeStyle = 'rgba(2, 12, 24, 0.38)';
    ctx.beginPath();
    ctx.moveTo(xx, y + 1);
    ctx.lineTo(xx, y + h - 1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStatusHud(ctx, state) {
  const x = 24;
  const y = 20;
  const w = 356;
  const h = 238;
  drawPanel(ctx, x, y, w, h, {
    r: 12,
    fill: 'rgba(3, 11, 23, 0.8)',
    stroke: 'rgba(105, 215, 255, 0.23)',
    accent: C.cyan,
    shadow: true,
  });

  setFont(ctx, 9, 700, MONO);
  ctx.fillStyle = C.gold;
  trackedText(ctx, 'STARLIGHT DRIFT', x + 19, y + 24, 1.8);
  setFont(ctx, 8, 500, MONO);
  ctx.fillStyle = C.mute;
  ctx.textAlign = 'right';
  ctx.fillText('SCOUT // LIVE', x + w - 18, y + 24);
  ctx.textAlign = 'left';

  setFont(ctx, 8.5, 700, MONO);
  ctx.fillStyle = C.mute;
  trackedText(ctx, 'FUEL CELLS', x + 19, y + 45, 1);
  setFont(ctx, 11, 700, MONO);
  ctx.fillStyle = state.fuel < 24 ? C.coral : C.ink;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(state.fuel)} / ${state.maxFuel}`, x + w - 19, y + 45);
  ctx.textAlign = 'left';
  drawFuelBar(ctx, x + 19, y + 51, w - 38, 11, state.fuel, state.maxFuel);

  const hullLow = state.hull < 30;
  const hullFlash = 0.55 + 0.45 * Math.sin(state.time * 10);
  setFont(ctx, 8.5, 700, MONO);
  ctx.fillStyle = hullLow ? `rgba(255, 119, 131, ${0.55 + hullFlash * 0.45})` : C.mute;
  trackedText(ctx, hullLow ? 'HULL CRITICAL' : 'HULL INTEGRITY', x + 19, y + 77, 1);
  setFont(ctx, 11, 700, MONO);
  ctx.fillStyle = hullLow ? C.coral : C.ink;
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(state.hull)} / ${state.maxHull}`, x + w - 19, y + 77);
  ctx.textAlign = 'left';
  drawHullBar(ctx, x + 19, y + 83, w - 38, 11, state.hull, state.maxHull, state.time);

  const metrics = [
    { label: 'CARGO', value: `${Math.round(state.cargo)}`, suffix: 'u', color: C.gold, x: x + 19, w: 100 },
    { label: 'SALVAGE', value: fmtNumber(state.credits), suffix: 'cr', color: C.ink, x: x + 126, w: 126 },
    { label: 'WORLDS', value: `${state.visited.size}/6`, suffix: '', color: C.teal, x: x + 262, w: 76 },
  ];
  for (const m of metrics) {
    setFont(ctx, 8, 700, MONO);
    ctx.fillStyle = C.mute;
    trackedText(ctx, m.label, m.x, y + 111, 0.8);
    setFont(ctx, m.label === 'SALVAGE' ? 21 : 24, 700, MONO);
    ctx.fillStyle = m.color;
    ctx.fillText(m.value, m.x, y + 134);
    const valueWidth = ctx.measureText(m.value).width;
    if (m.suffix) {
      setFont(ctx, 8.5, 500, MONO);
      ctx.fillStyle = C.mute;
      ctx.fillText(m.suffix, m.x + valueWidth + 4, y + 134);
    }
  }
  for (let i = 0; i < 6; i++) {
    const dotX = x + 282 + i * 9;
    const dotY = y + 143;
    ctx.fillStyle = i < state.visited.size ? C.teal : 'rgba(108, 145, 168, 0.24)';
    ctx.beginPath();
    ctx.arc(dotX, dotY, 2.1, 0, TAU);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(112, 208, 242, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 19, y + 151);
  ctx.lineTo(x + w - 19, y + 151);
  ctx.stroke();

  const objective = getObjective(state);
  setFont(ctx, 8, 700, MONO);
  ctx.fillStyle = objective.ready ? C.gold : C.cyan;
  trackedText(ctx, objective.ready ? 'DIRECTIVE // FINAL' : 'ACTIVE DIRECTIVE', x + 19, y + 169, 1.2);
  setFont(ctx, 13.5, 700, BODY);
  ctx.fillStyle = objective.ready ? C.gold : C.ink;
  ctx.fillText(fitText(ctx, objective.label, w - 38), x + 19, y + 188);
  setFont(ctx, 9.5, 500, MONO);
  ctx.fillStyle = C.soft;
  ctx.fillText(fitText(ctx, objective.detail, w - 38), x + 19, y + 205);
  setFont(ctx, 8, 500, MONO);
  ctx.fillStyle = C.dim;
  ctx.fillText(`T+ ${fmtTime(state.time)}   ·   GOAL ${GOAL_RESOURCES} u`, x + 19, y + 226);
  ctx.fillStyle = state.muted ? C.coral : C.teal;
  ctx.textAlign = 'right';
  ctx.fillText(state.muted ? 'AUDIO OFF' : 'AUDIO ON', x + w - 19, y + 226);
  ctx.textAlign = 'left';
}

function drawMinimap(ctx, state) {
  const x = 934;
  const y = 20;
  const w = 322;
  const h = 190;
  drawPanel(ctx, x, y, w, h, {
    r: 12,
    fill: 'rgba(3, 11, 23, 0.82)',
    stroke: 'rgba(105, 215, 255, 0.23)',
    accent: C.blue,
    shadow: true,
  });
  setFont(ctx, 8, 700, MONO);
  ctx.fillStyle = C.cyan;
  trackedText(ctx, 'HELIOS REACH // SECTOR MAP', x + 16, y + 23, 1);
  ctx.fillStyle = 'rgba(107, 238, 207, 0.8)';
  ctx.textAlign = 'right';
  ctx.fillText('LIVE', x + w - 16, y + 23);
  ctx.textAlign = 'left';

  const map = { x: x + 18, y: y + 36, w: w - 36, h: h - 52 };
  ctx.fillStyle = 'rgba(6, 23, 39, 0.7)';
  roundRectPath(ctx, map.x, map.y, map.w, map.h, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(100, 193, 225, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
  const scale = Math.min(map.w / state.world.width, map.h / state.world.height);
  const ox = map.x + (map.w - state.world.width * scale) / 2;
  const oy = map.y + (map.h - state.world.height * scale) / 2;
  const mx = (v) => ox + v * scale;
  const my = (v) => oy + v * scale;

  // Faint lanes.
  ctx.strokeStyle = 'rgba(104, 194, 232, 0.09)';
  ctx.lineWidth = 0.7;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(map.x + (map.w / 4) * i, map.y);
    ctx.lineTo(map.x + (map.w / 4) * i, map.y + map.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(map.x, map.y + (map.h / 4) * i);
    ctx.lineTo(map.x + map.w, map.y + (map.h / 4) * i);
    ctx.stroke();
  }

  // Camera viewport.
  ctx.strokeStyle = 'rgba(152, 233, 255, 0.23)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(mx(state.camera.x - VIEW_W / 2), my(state.camera.y - VIEW_H / 2), VIEW_W * scale, VIEW_H * scale);

  if (state.course) {
    ctx.strokeStyle = 'rgba(255, 211, 122, 0.52)';
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(mx(state.ship.x), my(state.ship.y));
    ctx.lineTo(mx(state.course.x), my(state.course.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const station of state.stations) {
    ctx.fillStyle = 'rgba(111, 240, 200, 0.8)';
    ctx.fillRect(mx(station.x) - 2, my(station.y) - 2, 4, 4);
  }
  const labelRects = [];
  for (const planet of state.planets) {
    const px = mx(planet.x);
    const py = my(planet.y);
    if (planet.ring) {
      ctx.strokeStyle = hexA(planet.accent, 0.32);
      ctx.beginPath();
      ctx.ellipse(px, py, 7, 3, -0.25, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = planet.remaining > 0 ? planet.accent : 'rgba(119, 148, 170, 0.55)';
    ctx.beginPath();
    ctx.arc(px, py, planet.id === 'beacon' ? 4.2 : 3, 0, TAU);
    ctx.fill();
    if (planet.visited) {
      ctx.strokeStyle = C.teal;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(px, py, 5.6, 0, TAU);
      ctx.stroke();
    }
    const shortName = planet.name.split(' ')[0].toUpperCase();
    setFont(ctx, 6.2, 700, MONO);
    const tw = ctx.measureText(shortName).width;
    const candidates = [
      { x: px + 7, y: py - 4, w: tw, h: 8 },
      { x: px - tw - 7, y: py - 4, w: tw, h: 8 },
      { x: px - tw / 2, y: py + 7, w: tw, h: 8 },
      { x: px - tw / 2, y: py - 14, w: tw, h: 8 },
    ];
    let labelRect = null;
    for (const cand of candidates) {
      if (cand.x < map.x + 2 || cand.x + cand.w > map.x + map.w - 2 || cand.y < map.y + 2 || cand.y + cand.h > map.y + map.h - 2) continue;
      if (labelRects.some((r) => rectsOverlap(cand, r, 2))) continue;
      labelRect = cand;
      break;
    }
    if (labelRect) {
      labelRects.push(labelRect);
      const lx = clamp(px, labelRect.x, labelRect.x + labelRect.w);
      const ly = clamp(py, labelRect.y, labelRect.y + labelRect.h);
      ctx.strokeStyle = 'rgba(196, 231, 247, 0.22)';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(lx, ly);
      ctx.stroke();
      ctx.fillStyle = planet.remaining > 0 ? 'rgba(214, 242, 252, 0.82)' : 'rgba(140, 169, 188, 0.7)';
      ctx.textAlign = 'center';
      ctx.fillText(shortName, labelRect.x + labelRect.w / 2, labelRect.y + 6.4);
      ctx.textAlign = 'left';
    }
  }
  // Ship marker.
  const sx = mx(state.ship.x);
  const sy = my(state.ship.y);
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = C.ink;
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3, -3);
  ctx.lineTo(-1, 0);
  ctx.lineTo(-3, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(110, 247, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(sx, sy, 7, 0, TAU);
  ctx.stroke();
  setFont(ctx, 6.8, 700, MONO);
  ctx.fillStyle = 'rgba(111, 240, 200, 0.86)';
  ctx.fillRect(x + 18, y + h - 13, 4.5, 4.5);
  ctx.fillStyle = 'rgba(158, 208, 218, 0.8)';
  ctx.fillText('WRECK = FUEL + HULL', x + 28, y + h - 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.mute;
  ctx.fillText('BEACON // HOME', x + w - 18, y + h - 8);
  ctx.textAlign = 'left';
}

function drawTargetCard(ctx, state) {
  const x = 934;
  const y = 218;
  const w = 322;
  const h = 126;
  drawPanel(ctx, x, y, w, h, {
    r: 10,
    fill: 'rgba(3, 11, 23, 0.8)',
    stroke: 'rgba(255, 211, 122, 0.22)',
    accent: C.gold,
  });
  let target = null;
  let kind = null;
  if (state.course?.id) {
    target = [...state.planets, ...state.stations].find((entry) => entry.id === state.course.id) ?? null;
    kind = state.course.kind;
  }
  if (!target) {
    const near = nearestContact(state);
    target = near?.target ?? null;
    kind = near?.kind ?? null;
  }
  setFont(ctx, 8, 700, MONO);
  ctx.fillStyle = C.gold;
  trackedText(ctx, state.course ? 'COURSE LOCK' : 'NEAREST CONTACT', x + 16, y + 24, 1.1);
  setFont(ctx, 8, 500, MONO);
  ctx.fillStyle = C.dim;
  ctx.textAlign = 'right';
  ctx.fillText(state.course ? 'AUTOPILOT READY' : 'SCANNING', x + w - 16, y + 24);
  ctx.textAlign = 'left';
  if (!target) return;
  setFont(ctx, 17, 700, BODY);
  ctx.fillStyle = C.ink;
  ctx.fillText(fitText(ctx, target.name, w - 32), x + 16, y + 49);
  const d = Math.hypot(state.ship.x - target.x, state.ship.y - target.y);
  setFont(ctx, 8.5, 500, MONO);
  ctx.fillStyle = kind === 'station' ? C.teal : C.soft;
  ctx.fillText(kind === 'station' ? 'DERELICT FUEL CACHE' : `${target.resource.toUpperCase()} // ${target.remaining ?? target.amount} UNITS`, x + 16, y + 67);
  ctx.fillStyle = C.dim;
  ctx.fillText(`RANGE ${fmtNumber(d)} KM`, x + 16, y + 83);
  const progress = kind === 'station' ? 1 : target.amount > 0 ? 1 - target.remaining / target.amount : 1;
  const barX = x + 16;
  const barY = y + 96;
  const barW = w - 55;
  ctx.fillStyle = 'rgba(91, 123, 145, 0.2)';
  ctx.fillRect(barX, barY, barW, 4);
  ctx.fillStyle = kind === 'station' ? C.teal : C.gold;
  ctx.fillRect(barX, barY, barW * clamp(progress, 0, 1), 4);
  const dockNow = dockableNow(state);
  const dockTarget = dockNow && dockNow.target.id === target.id;
  setFont(ctx, 8, 700, MONO);
  if (dockTarget) {
    ctx.fillStyle = C.gold;
    ctx.fillText('E TO DOCK', x + 16, y + 110);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.soft;
    ctx.fillText(`RANGE ${fmtNumber(d)} KM`, x + w - 16, y + 110);
    ctx.textAlign = 'left';
  } else {
    // P1-4/P1-5: no duplicated RANGE/AUTOPILOT copy; a freshly serviced dock
    // reads as serviced instead of inviting another click-to-plot.
    const dockedHere = kind === 'station' && state.dockedAt === target.id && state.time < (state.dockedUntil ?? 0);
    ctx.fillStyle = C.soft;
    ctx.fillText(
      dockedHere ? 'DOCKED  ·  FUEL + HULL RESTORED' : state.course ? `RANGE ${fmtNumber(d)} KM` : `RANGE ${fmtNumber(d)} KM  ·  CLICK TO PLOT`,
      x + 16,
      y + 110,
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = C.gold;
    ctx.fillText(kind === 'station' ? 'FUEL' : 'ARCHIVE', x + w - 16, y + 110);
    ctx.textAlign = 'left';
  }
}

function drawLog(ctx, state) {
  const x = 24;
  const y = 566;
  const w = 500;
  // Bottom edge stays above the hotkey bar (y 766) so the two never overlap.
  const h = 192;
  drawPanel(ctx, x, y, w, h, {
    r: 11,
    fill: 'rgba(3, 11, 23, 0.82)',
    stroke: 'rgba(105, 215, 255, 0.2)',
    accent: C.teal,
  });
  setFont(ctx, 8, 700, MONO);
  ctx.fillStyle = C.teal;
  trackedText(ctx, 'DISCOVERY LOG', x + 18, y + 24, 1.2);
  setFont(ctx, 7.5, 500, MONO);
  ctx.fillStyle = C.dim;
  ctx.textAlign = 'right';
  ctx.fillText(`LAST ${String(Math.min(5, state.log.length)).padStart(2, '0')}`, x + w - 18, y + 24);
  ctx.textAlign = 'left';
  const entries = state.log.slice(-5);
  for (let i = 0; i < 5; i++) {
    const rowY = y + 52 + i * 26;
    if (i < entries.length) {
      const entry = entries[i];
      const latest = i === entries.length - 1;
      if (latest) {
        roundRectPath(ctx, x + 12, rowY - 14, w - 24, 25, 5);
        ctx.fillStyle = 'rgba(87, 239, 205, 0.07)';
        ctx.fill();
        ctx.fillStyle = C.teal;
        ctx.fillRect(x + 12, rowY - 12, 2, 20);
      }
      setFont(ctx, 8.5, 500, MONO);
      ctx.fillStyle = latest ? C.cyan : 'rgba(113, 160, 184, 0.9)';
      ctx.fillText(fmtTime(entry.time), x + 22, rowY + 2);
      setFont(ctx, 9.5, 500, MONO);
      ctx.fillStyle = latest ? C.ink : 'rgba(188, 216, 229, 0.78)';
      const msg = fitText(ctx, entry.text, w - 105);
      ctx.fillText(msg, x + 72, rowY + 2);
      ctx.fillStyle =
        entry.kind === 'discover' ? C.gold : entry.kind === 'fuel' ? C.teal : entry.kind === 'danger' ? C.coral : 'rgba(110, 247, 255, 0.42)';
      ctx.beginPath();
      ctx.arc(x + w - 18, rowY - 2, 2.1, 0, TAU);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(112, 162, 188, 0.08)';
      ctx.beginPath();
      ctx.moveTo(x + 18, rowY + 4);
      ctx.lineTo(x + w - 18, rowY + 4);
      ctx.stroke();
    }
  }
  setFont(ctx, 7.5, 500, MONO);
  ctx.fillStyle = 'rgba(88, 127, 150, 0.8)';
  ctx.fillText('ARCHIVE SYNCED TO BEACON PRIME · AUTO-SAVE', x + 18, y + h - 10);
}

function drawNotification(ctx, state) {
  if (!state.notification) return;
  const n = state.notification;
  if (state.time > n.until) return;
  const x = 408;
  const y = 20;
  const w = 482;
  const h = 54;
  const tone = n.tone === 'good' ? C.teal : n.tone === 'win' ? C.gold : n.tone === 'danger' ? C.coral : C.cyan;
  drawPanel(ctx, x, y, w, h, {
    r: 9,
    fill: 'rgba(4, 15, 29, 0.88)',
    stroke: hexA(tone, 0.32),
    accent: tone,
    brackets: false,
    shadow: true,
  });
  ctx.save();
  ctx.translate(x + 25, y + h / 2);
  ctx.rotate(Math.PI / 4);
  ctx.strokeStyle = tone;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-6, -6, 12, 12);
  ctx.fillStyle = hexA(tone, 0.28);
  ctx.fillRect(-3, -3, 6, 6);
  ctx.restore();
  setFont(ctx, 10, 700, MONO);
  ctx.fillStyle = tone;
  trackedText(ctx, n.text, x + 46, y + 22, 1.1);
  setFont(ctx, 9, 500, MONO);
  ctx.fillStyle = C.soft;
  ctx.fillText(fitText(ctx, n.detail, w - 64), x + 46, y + 38);
}

function drawFooter(ctx, state) {
  const y = 788;
  ctx.save();
  ctx.fillStyle = 'rgba(2, 8, 17, 0.66)';
  roundRectPath(ctx, 450, 766, 500, 22, 8);
  ctx.fill();
  setFont(ctx, 8, 500, MONO);
  ctx.fillStyle = 'rgba(130, 179, 202, 0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('WASD FLY  ·  SHIFT BOOST  ·  CLICK COURSE  ·  E DOCK  ·  P PAUSE  ·  M MUTE  ·  R RESTART', 700, y - 1);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawHud(ctx, state) {
  drawStatusHud(ctx, state);
  drawMinimap(ctx, state);
  drawTargetCard(ctx, state);
  drawNotification(ctx, state);
  drawLog(ctx, state);
  drawFooter(ctx, state);
}

function drawButton(ctx, rect, label, sublabel, options = {}) {
  const { primary = false, danger = false } = options;
  const accent = danger ? C.coral : primary ? C.gold : C.cyan;
  const x = rect.x;
  const y = rect.y;
  const w = rect.w;
  const h = rect.h;
  ctx.save();
  const bg = ctx.createLinearGradient(x, y, x + w, y + h);
  if (primary) {
    bg.addColorStop(0, 'rgba(255, 211, 122, 0.23)');
    bg.addColorStop(0.5, 'rgba(255, 177, 89, 0.12)');
    bg.addColorStop(1, 'rgba(50, 187, 194, 0.1)');
  } else {
    bg.addColorStop(0, 'rgba(38, 127, 155, 0.25)');
    bg.addColorStop(1, 'rgba(10, 31, 51, 0.6)');
  }
  roundRectPath(ctx, x, y, w, h, 9);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = hexA(accent, 0.6);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(x, y + 1, 4, h - 2);
  setFont(ctx, 13, 700, MONO);
  ctx.fillStyle = primary ? '#fff1c9' : C.ink;
  trackedText(ctx, label, x + 24, y + (sublabel ? 25 : h / 2 + 5), 0.9);
  if (sublabel) {
    setFont(ctx, 8, 500, MONO);
    ctx.fillStyle = hexA(accent, 0.75);
    ctx.fillText(sublabel, x + 24, y + 42);
  }
  setFont(ctx, 20, 500, MONO);
  ctx.fillStyle = accent;
  ctx.textAlign = 'right';
  ctx.fillText('›', x + w - 22, y + h / 2 + 7);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawTitle(ctx, state) {
  drawBackground(ctx, state);
  drawAsteroids(ctx, state);

  // Hero world: Ember Reef enlarged to anchor the right half of the title.
  const ember = state.world.planets.find((p) => p.id === 'ember');
  drawPlanetSprite(ctx, state, ember, 1032, 318, { scale: 2.08, label: false });

  // Two quieter worlds give the title depth without competing with the CTA.
  const tide = state.world.planets.find((p) => p.id === 'tide');
  ctx.save();
  ctx.globalAlpha = 0.34;
  drawPlanetSprite(ctx, state, tide, 790, 148, { scale: 0.38, label: false });
  ctx.restore();
  const frost = state.world.planets.find((p) => p.id === 'frost');
  ctx.save();
  ctx.globalAlpha = 0.58;
  drawPlanetSprite(ctx, state, frost, 1178, 658, { scale: 0.62, label: false });
  ctx.restore();

  // Left-side readability veil, under the Kite so the hero ship stays crisp.
  const veil = ctx.createLinearGradient(0, 0, 820, 0);
  veil.addColorStop(0, 'rgba(2, 6, 16, 0.76)');
  veil.addColorStop(0.56, 'rgba(2, 6, 16, 0.4)');
  veil.addColorStop(1, 'rgba(2, 6, 16, 0)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, 840, VIEW_H);

  const shipP = { x: 742, y: 550 };
  // Engine wake first, so the hull sits cleanly on top of its own trail.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 38; i++) {
    const back = 30 + i * 6.5;
    const a = 0.34 * (1 - i / 38);
    const wobble = Math.sin(i * 1.8 + state.time) * 4.5;
    ctx.fillStyle = i % 3 === 0 ? `rgba(255, 190, 104, ${a})` : `rgba(110, 247, 255, ${a})`;
    ctx.beginPath();
    ctx.arc(
      shipP.x - Math.cos(state.ship.angle) * back + Math.sin(state.ship.angle) * wobble,
      shipP.y - Math.sin(state.ship.angle) * back - Math.cos(state.ship.angle) * wobble,
      1.8 + (i % 4),
      0,
      TAU,
    );
    ctx.fill();
  }
  ctx.restore();
  drawShip(ctx, {
    ...state,
    ship: {
      ...state.ship,
      x: state.camera.x + shipP.x - VIEW_W / 2,
      y: state.camera.y + shipP.y - VIEW_H / 2,
    },
  }, 1.82);

  setFont(ctx, 9, 700, MONO);
  ctx.fillStyle = C.gold;
  trackedText(ctx, 'MAKEFUN ORIGINAL  //  DEEP SPACE SALVAGE PROTOCOL', 82, 132, 2.2);
  ctx.fillStyle = 'rgba(110, 247, 255, 0.55)';
  trackedText(ctx, 'SECTOR 07  ·  HELIOS REACH', 82, 152, 1.4);

  const titleGrad = ctx.createLinearGradient(80, 190, 600, 380);
  titleGrad.addColorStop(0, '#f5fdff');
  titleGrad.addColorStop(0.58, '#adeeff');
  titleGrad.addColorStop(1, '#6ef7ff');
  setFont(ctx, 73, 900, DISPLAY);
  ctx.fillStyle = titleGrad;
  ctx.shadowColor = 'rgba(72, 223, 255, 0.35)';
  ctx.shadowBlur = 26;
  trackedText(ctx, 'STARLIGHT', 80, 246, 9);
  ctx.shadowBlur = 0;
  const driftGrad = ctx.createLinearGradient(80, 300, 470, 390);
  driftGrad.addColorStop(0, '#fff5d5');
  driftGrad.addColorStop(0.45, '#ffd37a');
  driftGrad.addColorStop(1, '#ff925b');
  setFont(ctx, 106, 900, DISPLAY);
  ctx.fillStyle = driftGrad;
  ctx.shadowColor = 'rgba(255, 174, 87, 0.32)';
  ctx.shadowBlur = 24;
  trackedText(ctx, 'DRIFT', 76, 343, 8);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 211, 122, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(82, 366);
  ctx.lineTo(540, 366);
  ctx.stroke();
  ctx.fillStyle = C.gold;
  ctx.fillRect(82, 365, 70, 2);

  setFont(ctx, 15, 500, BODY);
  ctx.fillStyle = 'rgba(224, 243, 252, 0.94)';
  ctx.fillText('Five lost worlds. One failing ship. Bring the archive home.', 84, 400);

  const start = { x: 84, y: 440, w: 316, h: 61 };
  drawButton(ctx, start, 'BEGIN EXPEDITION', 'ENTER / CLICK TO LAUNCH', { primary: true });
  state.ui = { start };
  setFont(ctx, 8, 700, MONO);
  ctx.fillStyle = 'rgba(148, 195, 214, 0.9)';
  trackedText(ctx, 'WASD FLY  ·  SHIFT BOOST  ·  CLICK COURSE  ·  E DOCK  ·  P PAUSE  ·  M MUTE  ·  R RESTART', 85, 538, 0.35);

  setFont(ctx, 7.5, 500, MONO);
  ctx.fillStyle = 'rgba(91, 130, 151, 0.85)';
  ctx.textAlign = 'center';
  ctx.fillText('STARLIGHT DRIFT  ·  AN ORIGINAL BROWSER GAME  ·  NO NETWORK REQUIRED', VIEW_W / 2, 782);
  ctx.textAlign = 'left';
}

function drawRouteMap(ctx, state, x, y, w, h) {
  drawPanel(ctx, x, y, w, h, {
    r: 9,
    fill: 'rgba(4, 14, 27, 0.65)',
    stroke: 'rgba(105, 215, 255, 0.16)',
    brackets: false,
  });
  setFont(ctx, 8, 700, MONO);
  ctx.fillStyle = C.cyan;
  trackedText(ctx, 'ROUTE ARCHIVE // HELIOS REACH', x + 16, y + 22, 1);
  const pad = 18;
  const mapW = w - pad * 2;
  const mapH = h - 42;
  const scale = Math.min(mapW / state.world.width, mapH / state.world.height);
  const ox = x + (w - state.world.width * scale) / 2;
  const oy = y + 32 + (mapH - state.world.height * scale) / 2;
  const mx = (v) => ox + v * scale;
  const my = (v) => oy + v * scale;
  ctx.strokeStyle = 'rgba(255, 211, 122, 0.14)';
  ctx.lineWidth = 0.8;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + pad, y + 32 + (mapH / 4) * i);
    ctx.lineTo(x + w - pad, y + 32 + (mapH / 4) * i);
    ctx.stroke();
  }

  // Route order follows the expedition log: Beacon departure first, then each
  // "First contact" in the order it was recorded.
  const order = [];
  const addId = (id) => {
    if (id && !order.includes(id)) order.push(id);
  };
  const entries = (state.summary?.log ?? state.log ?? []).slice().sort((a, b) => a.time - b.time);
  for (const entry of entries) {
    if (!entry?.text) continue;
    if (entry.text.startsWith('Departed Beacon Prime')) addId('beacon');
    const contact = entry.text.match(/^First contact — (.+?) \/\//);
    if (!contact) continue;
    const planet = state.planets.find((p) => p.name === contact[1]);
    if (planet) addId(planet.id);
  }
  for (const p of state.planets) {
    if (p.id === 'beacon' || state.visited?.has?.(p.id)) addId(p.id);
  }
  if (!order.includes('beacon')) addId('beacon');
  const points = order.map((id) => state.planets.find((p) => p.id === id)).filter(Boolean);

  // Thick underglow plus a brighter core reads as a flown route, not a grid line.
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 193, 104, 0.2)';
  ctx.lineWidth = 5;
  ctx.shadowColor = 'rgba(255, 193, 104, 0.55)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i === 0) ctx.moveTo(mx(p.x), my(p.y));
    else ctx.lineTo(mx(p.x), my(p.y));
  }
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255, 225, 163, 0.72)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([5, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const px = mx(p.x);
    const py = my(p.y);
    ctx.fillStyle = p.accent;
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = hexA(p.accent, 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px, py, 7, 0, TAU);
    ctx.stroke();
    // Number badge offset up-right so it never sits on the route or planet name.
    const bx = px + 8;
    const by = py - 8;
    ctx.fillStyle = 'rgba(4, 13, 25, 0.96)';
    ctx.strokeStyle = hexA(p.accent, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(bx, by, 5.4, 0, TAU);
    ctx.fill();
    ctx.stroke();
    setFont(ctx, 6.5, 700, MONO);
    ctx.fillStyle = C.ink;
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), bx, by + 2.3);
    setFont(ctx, 6.3, 700, MONO);
    ctx.fillStyle = 'rgba(208, 239, 250, 0.8)';
    ctx.fillText(p.name.split(' ')[0].toUpperCase(), px, py + 17);
    ctx.textAlign = 'left';
  }
}

function drawConclusion(ctx, state) {
  drawBackground(ctx, state);
  drawAsteroids(ctx, state);
  const beacon = state.world.planets.find((p) => p.id === 'beacon');
  drawPlanetSprite(ctx, state, beacon, 1130, 160, { scale: 1.4, label: false });
  ctx.fillStyle = 'rgba(1, 5, 12, 0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const won = state.mode === 'won';
  const summary = state.summary ?? {
    time: state.time,
    cargo: state.cargo,
    credits: state.credits,
    visited: state.visited.size,
    fuel: state.fuel,
    hull: state.hull,
    log: state.log,
  };
  const px = 150;
  const py = 62;
  const pw = 980;
  const ph = 676;
  drawPanel(ctx, px, py, pw, ph, {
    r: 18,
    fill: 'rgba(3, 11, 23, 0.9)',
    stroke: won ? 'rgba(255, 211, 122, 0.38)' : 'rgba(255, 124, 143, 0.4)',
    accent: won ? C.gold : C.coral,
    shadow: true,
  });

  const accent = won ? C.gold : C.coral;
  const modalCenterX = px + pw / 2;
  setFont(ctx, 8.5, 700, MONO);
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.fillText(won ? 'BEACON PRIME // ARCHIVE TRANSMISSION COMPLETE' : 'DEEP SPACE // EMERGENCY BEACON LOST', modalCenterX, py + 34);
  ctx.textAlign = 'left';

  const title = won ? 'MISSION COMPLETE' : 'SIGNAL LOST';
  const grad = ctx.createLinearGradient(modalCenterX - 330, 0, modalCenterX + 330, 0);
  if (won) {
    grad.addColorStop(0, '#fff7dd');
    grad.addColorStop(0.45, '#ffd37a');
    grad.addColorStop(1, '#ff9e61');
  } else {
    grad.addColorStop(0, '#ffd9df');
    grad.addColorStop(0.5, '#ff7c8f');
    grad.addColorStop(1, '#ff9d6a');
  }
  let titleSize = 47;
  const titleMaxWidth = pw - 80;
  setFont(ctx, titleSize, 900, DISPLAY);
  while (titleSize > 20 && ctx.measureText(title).width > titleMaxWidth) {
    titleSize -= 1;
    setFont(ctx, titleSize, 900, DISPLAY);
  }
  ctx.fillStyle = grad;
  ctx.textAlign = 'center';
  ctx.shadowColor = won ? 'rgba(255, 190, 100, 0.28)' : 'rgba(255, 100, 120, 0.3)';
  ctx.shadowBlur = 22;
  ctx.fillText(title, modalCenterX, py + 92);
  ctx.shadowBlur = 0;
  setFont(ctx, 12, 500, MONO);
  ctx.fillStyle = C.soft;
  ctx.fillText(
    won ? 'The Helios Reach is on the record. Every lost light has a name again.' : `Fuel reserves exhausted. ${summary.reason ?? 'The Reach keeps what it catches.'}`,
    VIEW_W / 2,
    py + 117,
  );
  ctx.textAlign = 'left';

  const grade = won ? (summary.grade ?? 'A') : '—';
  const gradeColor = grade === 'S' ? C.gold : grade === 'A' ? C.teal : grade === 'B' ? C.soft : C.coral;
  if (won) {
    const gx = px + pw - 150;
    const gy = py + 42;
    drawPanel(ctx, gx, gy, 118, 79, {
      r: 10,
      fill: 'rgba(255, 199, 106, 0.08)',
      stroke: hexA(gradeColor, 0.5),
      accent: gradeColor,
      brackets: false,
      shadow: true,
    });
    setFont(ctx, 6.8, 700, MONO);
    ctx.fillStyle = gradeColor;
    ctx.textAlign = 'left';
    trackedText(ctx, 'EXPEDITION GRADE', gx + 59, gy + 20, 0.8, 'center');
    setFont(ctx, 39, 900, DISPLAY);
    ctx.fillStyle = gradeColor;
    ctx.shadowColor = hexA(gradeColor, 0.45);
    ctx.shadowBlur = 16;
    ctx.textAlign = 'center';
    ctx.fillText(grade, gx + 59, gy + 60);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
    setFont(ctx, 10.5, 500, MONO);
    ctx.fillStyle = C.soft;
    ctx.textAlign = 'center';
    const comment = gradeComment(grade);
    ctx.fillText(`${grade}  —  ${comment}`, VIEW_W / 2, py + 138);
    ctx.textAlign = 'left';
  }

  const hullValue = Math.round(summary.hull ?? state.hull ?? 100);
  const stats = [
    { label: 'MISSION TIME', value: fmtTime(summary.time), sub: 'T+ SINCE LAUNCH', color: C.cyan },
    { label: 'RESOURCES', value: `${summary.cargo}`, sub: `OF ${GOAL_RESOURCES} REQUIRED`, color: C.gold },
    { label: 'HULL', value: `${hullValue}%`, sub: 'INTEGRITY', color: hullValue >= 80 ? C.green : hullValue >= 40 ? C.gold : C.coral },
    { label: 'WORLDS', value: `${summary.visited}/6`, sub: 'CHARTED', color: C.teal },
    { label: 'SALVAGE', value: fmtNumber(summary.credits), sub: `${summary.cargo} CARGO × 8 CR`, color: C.ink },
  ];
  const cardW = 167;
  const gap = 13;
  const startX = px + 40;
  for (let i = 0; i < stats.length; i++) {
    const card = stats[i];
    const cx = startX + i * (cardW + gap);
    const cy = py + 156;
    drawPanel(ctx, cx, cy, cardW, 80, {
      r: 8,
      fill: 'rgba(8, 22, 37, 0.7)',
      stroke: 'rgba(119, 204, 230, 0.17)',
      brackets: false,
    });
    setFont(ctx, 7.2, 700, MONO);
    ctx.fillStyle = C.mute;
    trackedText(ctx, card.label, cx + 13, cy + 20, 0.6);
    setFont(ctx, 25, 700, MONO);
    ctx.fillStyle = card.color;
    ctx.fillText(card.value, cx + 13, cy + 48);
    setFont(ctx, 6.2, 500, MONO);
    ctx.fillStyle = C.dim;
    ctx.fillText(card.sub, cx + 13, cy + 65);
  }

  drawRouteMap(ctx, state, px + 40, py + 257, 404, 242);

  // Highlight reel.
  const hx = px + 464;
  const hy = py + 257;
  const hw = pw - 504;
  const hh = 242;
  drawPanel(ctx, hx, hy, hw, hh, {
    r: 9,
    fill: 'rgba(4, 14, 27, 0.68)',
    stroke: 'rgba(119, 204, 230, 0.16)',
    brackets: false,
  });
  setFont(ctx, 8, 700, MONO);
  ctx.fillStyle = won ? C.gold : C.coral;
  trackedText(ctx, won ? 'LOG HIGHLIGHTS // EXPEDITION RECORD' : 'LAST TRANSMISSIONS', hx + 16, hy + 22, 1);
  const events = summary.log.filter((entry) => entry.kind === 'discover' || entry.kind === 'win' || entry.kind === 'danger').slice(-4);
  const rows = events.length > 0 ? events : summary.log.slice(-4);
  for (let i = 0; i < rows.length; i++) {
    const entry = rows[i];
    const ry = hy + 52 + i * 45;
    ctx.fillStyle = 'rgba(85, 189, 215, 0.08)';
    roundRectPath(ctx, hx + 14, ry - 18, hw - 28, 35, 5);
    ctx.fill();
    setFont(ctx, 8, 500, MONO);
    ctx.fillStyle = accent;
    ctx.fillText(fmtTime(entry.time), hx + 25, ry - 1);
    setFont(ctx, 9, 500, MONO);
    ctx.fillStyle = C.soft;
    ctx.fillText(fitText(ctx, entry.text, hw - 108), hx + 78, ry - 1);
    ctx.fillStyle = won ? C.teal : C.coral;
    ctx.beginPath();
    ctx.arc(hx + hw - 24, ry - 5, 2.1, 0, TAU);
    ctx.fill();
  }
  if (rows.length === 0) {
    setFont(ctx, 9.5, 500, MONO);
    ctx.fillStyle = C.mute;
    ctx.fillText('No transmissions survived.', hx + 20, hy + 58);
  }

  // Epilogue and buttons.
  setFont(ctx, 11, 500, MONO);
  ctx.fillStyle = C.soft;
  ctx.textAlign = 'center';
  if (won) {
    ctx.fillText('"Not every light in the dark is a star. Some of them are ours."', VIEW_W / 2, py + 537);
    setFont(ctx, 8, 500, MONO);
    ctx.fillStyle = C.dim;
    ctx.fillText(`Final fuel ${Math.round(summary.fuel)}%  ·  hull ${hullValue}%  ·  ${summary.cargo} resource units  ·  ${fmtNumber(summary.credits)} salvage`, VIEW_W / 2, py + 556);
  } else {
    ctx.fillText('Beacon Prime heard the last packet. The Reach remembers.', VIEW_W / 2, py + 537);
    setFont(ctx, 8, 500, MONO);
    ctx.fillStyle = C.dim;
    ctx.fillText(`Run ended at ${fmtTime(summary.time)}  ·  hull ${hullValue}%  ·  ${summary.cargo} resource units aboard  ·  ${summary.visited}/6 worlds charted`, VIEW_W / 2, py + 556);
  }
  ctx.textAlign = 'left';

  const restart = { x: VIEW_W / 2 - 132, y: py + 578, w: 264, h: 55 };
  drawButton(ctx, restart, won ? 'FLY AGAIN' : 'NEW EXPEDITION', 'R RESTART  ·  M MUTE', { primary: won, danger: !won });
  state.ui = { restart };
  setFont(ctx, 7.5, 500, MONO);
  ctx.fillStyle = C.dim;
  ctx.textAlign = 'center';
  ctx.fillText('STARLIGHT DRIFT  ·  THANK YOU FOR CHARTING THE REACH', VIEW_W / 2, py + ph - 18);
  ctx.textAlign = 'left';
}

function drawPause(ctx, state) {
  ctx.save();
  ctx.fillStyle = 'rgba(1, 5, 11, 0.66)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 438;
  const y = 278;
  const w = 404;
  const h = 242;
  drawPanel(ctx, x, y, w, h, {
    r: 14,
    fill: 'rgba(4, 14, 27, 0.95)',
    stroke: 'rgba(110, 247, 255, 0.36)',
    accent: C.cyan,
    shadow: true,
  });
  setFont(ctx, 9, 700, MONO);
  ctx.fillStyle = C.cyan;
  ctx.textAlign = 'center';
  trackedText(ctx, 'FLIGHT COMPUTER // HOLD', VIEW_W / 2, y + 34, 1.8);
  setFont(ctx, 40, 900, DISPLAY);
  ctx.fillStyle = C.ink;
  trackedText(ctx, 'PAUSED', VIEW_W / 2, y + 86, 3);
  ctx.textAlign = 'left';
  setFont(ctx, 10.5, 500, MONO);
  ctx.fillStyle = C.soft;
  const rows = [
    ['P', 'RESUME FLIGHT'],
    ['R', 'RESTART EXPEDITION'],
    ['M', state.muted ? 'UNMUTE AUDIO' : 'MUTE AUDIO'],
    ['CLICK', 'PLOT A NEW COURSE'],
  ];
  for (let i = 0; i < rows.length; i++) {
    const ry = y + 118 + i * 20;
    setFont(ctx, 8, 700, MONO);
    ctx.fillStyle = C.gold;
    ctx.fillText(rows[i][0], x + 58, ry);
    setFont(ctx, 8.5, 500, MONO);
    ctx.fillStyle = C.soft;
    ctx.fillText(rows[i][1], x + 112, ry);
  }
  const resume = { x: x + 66, y: y + 194, w: w - 132, h: 36 };
  drawButton(ctx, resume, 'RESUME', '', { primary: true });
  state.ui = { resume, restart: null };
  ctx.restore();
}

export function renderGame(ctx, state) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (state.mode === 'title') {
    drawTitle(ctx, state);
    return;
  }
  if (state.mode === 'won' || state.mode === 'lost') {
    drawConclusion(ctx, state);
    return;
  }
  if (state.mode === 'paused') {
    drawWorldScene(ctx, state);
    drawHud(ctx, state);
    drawPause(ctx, state);
    return;
  }
  drawWorldScene(ctx, state);
  drawHud(ctx, state);
}
