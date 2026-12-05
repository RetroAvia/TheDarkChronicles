import { GFX } from '../core/quality.js';
import { withIcons, stripEmoji } from './icons.js';

/**
 * Creates an element. Text children go through withIcons(): any emoji in
 * them is drawn as the matching pixel icon (ui/icons.js), and emoji are
 * stripped from aria-label/title, where they would only be read aloud.
 */
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'aria-label' || key === 'title') { if (value != null) node.setAttribute(key, stripEmoji(value)); }
    else if (value !== undefined && value !== null) node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) {
    if (child == null) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      for (const part of withIcons(child)) node.appendChild(typeof part === 'string' ? document.createTextNode(part) : part);
    } else {
      node.appendChild(child);
    }
  }
  return node;
}

export const root = () => document.getElementById('ui-root');

export function mount(node) {
  root().appendChild(node);
  return node;
}

/** Clears the UI root, but lets whatever was on screen fade out over a
 * couple frames instead of vanishing instantly — new content (mounted right
 * after, by every caller) fades/rises in on top per its own entrance
 * animation, so the two together read as a soft crossfade between screens. */
export function clearRoot() {
  const r = root();
  const outgoing = Array.from(r.children);
  for (const node of outgoing) {
    // The outgoing screen lingers for ~170ms so the two screens crossfade —
    // but it stayed fully interactive for that whole window, which meant a
    // quick double-tap could land on a button belonging to the screen that
    // was already on its way out. Kill input on it the instant it starts to
    // leave, and hide it from assistive tech at the same time.
    node.style.pointerEvents = 'none';
    node.setAttribute('aria-hidden', 'true');
    node.classList.add('ra-anim-fade-out-quick');
    setTimeout(() => node.remove(), 170);
  }
}

/** A one-off full-screen radial flash, independent of #ui-root (so it layers
 * cleanly over both the outgoing menu and the incoming level fade rather
 * than competing with clearRoot()'s own crossfade) — used to punctuate the
 * moment a run actually begins (see Game.startGame). Removes itself; no
 * caller cleanup needed. */
export function flashScreen(className = 'ra-warp-flash', durationMs = 650) {
  if (GFX.reduceMotion || GFX.reduceFlashes) return; // a full-screen flash is exactly what reduced motion asks us to skip
  const node = document.createElement('div');
  node.className = className;
  document.body.appendChild(node);
  setTimeout(() => node.remove(), durationMs);
}

/** Copies text to the clipboard, with a fallback for browsers (older iOS,
 * non-HTTPS previews) where the async Clipboard API is missing or refused. */
export async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select?.();
    const ok = document.execCommand?.('copy');
    ta.remove();
    return !!ok;
  } catch {
    return false;
  }
}

/** Moves keyboard focus to a screen's main button — only when the player is
 * using a keyboard or gamepad, so touch users never see a stray focus ring. */
export function focusPrimary(node, keyboard) {
  if (!keyboard || !node) return;
  requestAnimationFrame(() => { if (node.isConnected) node.focus?.(); });
}

const FOCUSABLE = 'button:not([disabled]):not([hidden]), a[href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/** Every element keyboard focus can land on inside `root`, in order. */
export function focusables(root) {
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter((n) => !n.closest('[hidden]') && n.offsetParent !== null && !n.closest('[inert]'));
}

/**
 * Makes `node` (a .ra-screen overlay holding one panel) behave as a modal
 * dialog: labelled, focus kept inside while open, ESC closes it, focus goes
 * back to where it was when it closes. Returns close().
 * @param {HTMLElement} node
 * @param {object} o  label (accessible name), onClose, keyboard (move focus now)
 */
export function asDialog(node, { label, onClose = null, keyboard = false, initial = null } = {}) {
  const panel = node.querySelector('.ra-panel') || node;
  panel.setAttribute('role', panel.getAttribute('role') || 'dialog');
  panel.setAttribute('aria-modal', 'true');
  if (label) panel.setAttribute('aria-label', label);
  const previous = document.activeElement;
  let closed = false;
  const onKey = (e) => {
    if (!node.isConnected) { window.removeEventListener('keydown', onKey, true); return; }
    // only the dialog on top reacts
    const screens = document.querySelectorAll('.ra-screen');
    if (screens[screens.length - 1] !== node) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') return;
    const list = focusables(panel);
    if (!list.length) return;
    const first = list[0], last = list[list.length - 1];
    if (e.shiftKey && (document.activeElement === first || !panel.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (document.activeElement === last || !panel.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
  };
  window.addEventListener('keydown', onKey, true);
  node.addEventListener('ra-back', () => close());
  function close() {
    if (closed) return;
    closed = true;
    window.removeEventListener('keydown', onKey, true);
    node.remove();
    if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus({ preventScroll: true });
    onClose?.();
  }
  if (keyboard) focusPrimary(initial || focusables(panel)[0], true);
  return close;
}
