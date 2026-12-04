// Keyboard and pointer input for the fixed 1280x800 canvas.
// Held keys drive continuous flight; pressed keys are consumed once per frame.

import { VIEW_W, VIEW_H } from './render.js';

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const clicks = [];
  const pointer = { x: VIEW_W / 2, y: VIEW_H / 2, inside: false, down: false };
  let lastPointerType = 'mouse';

  const toCanvas = (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / Math.max(1, rect.width)) * VIEW_W;
    const y = ((event.clientY - rect.top) / Math.max(1, rect.height)) * VIEW_H;
    return { x, y };
  };

  const onKeyDown = (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (!event.repeat) {
      keys.add(code);
      pressed.add(code);
    }
    if (code === 'Escape' && document.activeElement && document.activeElement.blur) document.activeElement.blur();
  };

  const onKeyUp = (event) => {
    keys.delete(event.code);
  };

  const onBlur = () => {
    keys.clear();
  };

  const onMove = (event) => {
    const p = toCanvas(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.inside = p.x >= 0 && p.x <= VIEW_W && p.y >= 0 && p.y <= VIEW_H;
    if (event.pointerType) lastPointerType = event.pointerType;
  };

  const onDown = (event) => {
    const p = toCanvas(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.inside = p.x >= 0 && p.x <= VIEW_W && p.y >= 0 && p.y <= VIEW_H;
    if (event.pointerType) lastPointerType = event.pointerType;
    if (event.button !== undefined && event.button !== 0) return;
    clicks.push({ x: p.x, y: p.y, type: lastPointerType });
    if (canvas.setPointerCapture && event.pointerId !== undefined) {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        /* ignore pointer-capture failures in headless browsers */
      }
    }
    event.preventDefault();
  };

  const onUp = (event) => {
    pointer.down = false;
    if (canvas.releasePointerCapture && event.pointerId !== undefined) {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch {
        /* ignore */
      }
    }
  };

  const onLeave = () => {
    pointer.inside = false;
    pointer.down = false;
  };

  const onContextMenu = (event) => event.preventDefault();

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', onLeave);
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    pointer,
    isDown(...codes) {
      return codes.some((code) => keys.has(code));
    },
    pressed(code) {
      return pressed.has(code);
    },
    consume(code) {
      if (!pressed.has(code)) return false;
      pressed.delete(code);
      return true;
    },
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    clearPressed() {
      pressed.clear();
    },
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      canvas.removeEventListener('contextmenu', onContextMenu);
    },
  };
}
