import { el } from './dom.js';
import { t } from '../i18n/index.js';

/** Shown on touch devices held upright. A side-scrolling platformer needs
 * horizontal room: in portrait the visible slice of the world is roughly a
 * third of what the level design assumes, so the game asks for a rotation
 * first — and lets the player refuse, because a blocked screen with no way
 * out is worse than a cramped one.
 *
 * Mounted directly on <body>, not in #ui-root, so screen transitions
 * (clearRoot) can never wipe it while it is still relevant. */
export function OrientationOverlay({ onDismiss }) {
  const phone = el('div', { class: 'ra-rotate-phone' }, [
    el('div', { class: 'ra-rotate-phone-screen' })
  ]);

  return el('div', { class: 'ra-rotate', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('rotate.title') }, [
    el('div', { class: 'ra-rotate-inner' }, [
      phone,
      el('h2', { class: 'ra-rotate-title' }, t('rotate.title')),
      el('p', { class: 'ra-rotate-text' }, t('rotate.text')),
      el('button', {
        class: 'ra-btn ra-btn--ghost ra-rotate-dismiss',
        type: 'button',
        onclick: onDismiss
      }, t('rotate.dismiss'))
    ])
  ]);
}
