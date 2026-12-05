import { el, focusPrimary } from './dom.js';
import { t } from '../i18n/index.js';

const CHARS_PER_SEC = 55;
const ADVANCE_KEYS = new Set(['Enter', 'NumpadEnter', 'Space', 'Escape']);

/**
 * @param {object} p
 * @param {{title: string, text: string, actionText: string}} p.story
 * @param {boolean} [p.instant]  already read once: show the whole text at once
 * @param {boolean} [p.keyboard] the player is on keyboard/gamepad: focus the button
 */
export function StoryOverlay({ story, onContinue, instant = false, keyboard = false, results = null }) {
  const textNode = el('span', {});
  const caret = el('span', { class: 'ra-caret' }, '▌');
  const textWrap = el('p', { class: 'ra-story-text', 'aria-hidden': 'true' }, [textNode, caret]);

  const actionBtn = el('button', { class: 'ra-btn ra-btn--primary', style: 'opacity:0;pointer-events:none;' }, story.actionText);

  const full = story.text;
  let i = 0;
  let done = false;
  let left = false;
  let raf = null;
  let last = performance.now();
  let acc = 0;

  // Clicking the button, the skip link and pressing a key can all ask to
  // continue in the same instant — only the first one counts.
  const continueOnce = () => {
    if (left) return;
    left = true;
    window.removeEventListener('keydown', onKey);
    onContinue();
  };

  function finish() {
    done = true;
    textNode.textContent = full;
    caret.style.display = 'none';
    actionBtn.style.opacity = '1';
    actionBtn.style.pointerEvents = 'auto';
    if (raf) cancelAnimationFrame(raf);
    focusPrimary(actionBtn, keyboard);
  }

  function tick(now) {
    if (done) return;
    // Defensive: if this overlay is torn down some other way, stop ticking.
    if (!node.isConnected) return;
    const dt = (now - last) / 1000;
    last = now;
    acc += dt * CHARS_PER_SEC;
    while (acc >= 1 && i < full.length) {
      i++; acc -= 1;
    }
    textNode.textContent = full.slice(0, i);
    if (i >= full.length) { finish(); return; }
    raf = requestAnimationFrame(tick);
  }

  // ENTER/SPACE: first press shows the whole text, the second continues.
  // A focused button handles its own keys (the browser clicks it).
  function onKey(e) {
    if (!node.isConnected) { window.removeEventListener('keydown', onKey); return; }
    if (!ADVANCE_KEYS.has(e.code)) return;
    const tag = e.target?.tagName;
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'A') return;
    e.preventDefault?.();
    if (!done) finish();
    else if (e.code !== 'Escape') continueOnce();
  }
  // on the next tick: the key that opened this screen must not also act on it
  setTimeout(() => { if (!left && node.isConnected) window.addEventListener('keydown', onKey); }, 0);

  actionBtn.addEventListener('click', continueOnce);

  const skipBtn = el('button', { class: 'ra-story-skip', type: 'button', onclick: () => { if (done) continueOnce(); else finish(); } }, `${t('story.skip')} ›`);

  // End-of-level summary (time, crystals, bonus, score) above the outro text.
  const resultsRow = Array.isArray(results) && results.length
    ? el('div', { class: 'ra-results', role: 'status' }, results.map((r) => el('span', { class: 'ra-result-chip' }, r)))
    : null;

  const inner = el('div', { class: 'ra-story-inner' }, [
    resultsRow,
    el('h2', { class: 'ra-story-title' }, story.title),
    // screen readers get the whole text at once, not the typewriter
    el('p', { class: 'ra-sr-only' }, full),
    textWrap,
    el('div', { class: 'ra-story-actions' }, [actionBtn]),
    el('p', { class: 'ra-hint-line ra-story-hint' }, t('story.hint'))
  ]);

  const node = el('div', { class: 'ra-story', role: 'dialog', 'aria-label': story.title }, [skipBtn, inner]);
  node.addEventListener('click', (e) => {
    if (e.target === node && !done) finish();
  });

  if (instant) finish();
  else raf = requestAnimationFrame(tick);

  return node;
}
