// Moving around the menus without a mouse: arrow keys and gamepad.
//
// Keyboard: TAB works everywhere as usual; on screens marked
// data-nav="spatial" the arrow keys also move the focus to the nearest
// control in that direction (except inside text fields and sliders, where
// the arrows keep their normal job).
// Gamepad: D-pad / stick move the focus, A presses, B goes back, LB / RB
// switch the menu page. Game.update() calls padStep() when not playing.

import { focusables } from './dom.js';

const DIRS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** The screen on top (the last .ra-screen in the UI root), if any. */
export function topScreen() {
  const all = document.querySelectorAll('#ui-root > .ra-screen, body > .ra-rotate');
  return all.length ? all[all.length - 1] : null;
}

function centre(r) {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Focuses the nearest control from the current one in direction (dx, dy). */
export function moveFocus(dx, dy, root = topScreen()) {
  if (!root) return false;
  const list = focusables(root);
  if (!list.length) return false;
  const cur = document.activeElement;
  if (!cur || !root.contains(cur) || cur === document.body) {
    list[0].focus();
    return true;
  }
  const from = centre(cur.getBoundingClientRect());
  let best = null, bestScore = Infinity;
  for (const n of list) {
    if (n === cur) continue;
    const c = centre(n.getBoundingClientRect());
    const vx = c.x - from.x, vy = c.y - from.y;
    const along = vx * dx + vy * dy;
    if (along <= 2) continue;
    const across = Math.abs(vx * dy) + Math.abs(vy * dx);
    const score = along + across * 2.2;
    if (score < bestScore) { bestScore = score; best = n; }
  }
  if (best) {
    best.focus();
    best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    return true;
  }
  return false;
}

const TYPING = new Set(['TEXTAREA', 'SELECT']);
function keepsArrows(el, key) {
  if (!el) return false;
  if (TYPING.has(el.tagName)) return true;
  if (el.tagName === 'INPUT') {
    if (el.type === 'range') return key === 'ArrowLeft' || key === 'ArrowRight';
    return el.type !== 'checkbox' && el.type !== 'radio';
  }
  return el.dataset?.arrows === 'own';
}

let installed = false;
/** Arrow-key navigation on spatial screens. Installed once. */
export function installKeyboardNav() {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('keydown', (e) => {
    const dir = DIRS[e.key];
    if (!dir || e.altKey || e.ctrlKey || e.metaKey) return;
    const screen = topScreen();
    if (!screen || screen.dataset.nav !== 'spatial') return;
    if (keepsArrows(document.activeElement, e.key)) return;
    if (moveFocus(dir[0], dir[1], screen)) e.preventDefault();
  });
}

/** One step of gamepad navigation (called every frame outside gameplay). */
export function padStep(input) {
  const screen = topScreen();
  const up = input.consumeUi('up'), down = input.consumeUi('down');
  const left = input.consumeUi('left'), right = input.consumeUi('right');
  const a = input.consumeUi('a'), b = input.consumeUi('b');
  const lb = input.consumeUi('lb'), rb = input.consumeUi('rb');
  const start = input.consumeUi('start');
  if (!screen) return;
  const active = document.activeElement;
  // the map and other composite widgets handle their own arrows
  const own = active && screen.contains(active) && active.dataset?.arrows === 'own';
  const send = (key) => active?.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, bubbles: true }));
  if (up) { if (own) send('ArrowUp'); else moveFocus(0, -1, screen); }
  if (down) { if (own) send('ArrowDown'); else moveFocus(0, 1, screen); }
  if (left) { if (own) send('ArrowLeft'); else if (active?.type === 'range') stepRange(active, -1); else moveFocus(-1, 0, screen); }
  if (right) { if (own) send('ArrowRight'); else if (active?.type === 'range') stepRange(active, 1); else moveFocus(1, 0, screen); }
  if (lb || rb) screen.dispatchEvent(new CustomEvent('ra-page', { detail: rb ? 1 : -1 }));
  if (a || start) {
    if (active && screen.contains(active) && active !== document.body) active.click();
    else screen.dispatchEvent(new CustomEvent('ra-start'));
  }
  if (b) screen.dispatchEvent(new CustomEvent('ra-back'));
}

function stepRange(el, dir) {
  const step = Number(el.step) || 1;
  el.value = String(Math.min(Number(el.max), Math.max(Number(el.min), Number(el.value) + dir * step)));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
