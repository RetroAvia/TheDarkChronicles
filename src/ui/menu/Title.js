// The title screen: the logo over the animated scene (the canvas behind
// cycles through the eight dimensions), "press any key", the language
// switch. Any key, click, tap or gamepad button opens the menu.
import { el, focusPrimary } from '../dom.js';
import { icon } from '../icons.js';
import { APP_VERSION } from '../../version.js';
import { INSTAGRAM_HANDLE } from '../../rewards/rewards.js';
import { t, LANGS, lang } from '../../i18n/index.js';

const IGNORED = new Set(['Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'ContextMenu', 'F5', 'F11', 'F12']);

export function TitleScreen({ touch = false, keyboard = false, onStart, onLang }) {
  let left = false;
  const go = () => {
    if (left) return;
    left = true;
    window.removeEventListener('keydown', onKey);
    onStart();
  };
  const startBtn = el('button', { class: 'ra-title-start', type: 'button', onclick: go }, [
    icon('play'), ` ${touch ? t('title.tap') : t('title.press')}`
  ]);
  const langs = el('div', { class: 'ra-title-langs', role: 'group', 'aria-label': t('settings.language') }, LANGS.map((l) => el('button', {
    class: `ra-lang-btn ${l.id === lang() ? 'selected' : ''}`.trim(),
    type: 'button',
    lang: l.id,
    'aria-pressed': l.id === lang() ? 'true' : 'false',
    'aria-label': l.label,
    onclick: (e) => { e.stopPropagation(); onLang(l.id); }
  }, l.short)));

  function onKey(e) {
    if (!node.isConnected) { window.removeEventListener('keydown', onKey); return; }
    if (IGNORED.has(e.key) || e.target?.closest?.('.ra-title-langs')) return;
    if (e.target?.tagName === 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) return; // the button clicks itself
    e.preventDefault();
    go();
  }
  // registered on the next tick: the key that brought us here must not
  // also leave (ESC from the menu is still travelling up to window)
  setTimeout(() => { if (!left) window.addEventListener('keydown', onKey); }, 0);

  const node = el('div', { class: 'ra-screen ra-screen--title', 'data-nav': 'spatial' }, [
    el('div', { class: 'ra-title-block' }, [
      el('p', { class: 'ra-eyebrow ra-title-eyebrow' }, t('title.presents')),
      el('h1', { class: 'ra-title-logo' }, [el('span', {}, 'THE DARK'), el('span', {}, 'CHRONICLES')]),
      el('p', { class: 'ra-title-tagline' }, t('title.tagline')),
      startBtn
    ]),
    el('div', { class: 'ra-title-foot' }, [
      langs,
      el('p', { class: 'ra-title-meta' }, `v${APP_VERSION} · @${INSTAGRAM_HANDLE}`)
    ])
  ]);
  // a click or tap anywhere (but on the language buttons) starts too
  node.addEventListener('click', (e) => { if (!e.target.closest('.ra-title-langs') && e.target !== startBtn) go(); });
  node.addEventListener('ra-start', go);
  focusPrimary(startBtn, keyboard);
  return node;
}
