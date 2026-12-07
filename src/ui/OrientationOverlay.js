import { el } from './dom.js';
import { t } from '../i18n/index.js';

function isInAppBrowser() {
  const ua = navigator.userAgent || '';
  return /Instagram|FBAN|FBAV|TikTok|BytedanceWebview|Line\/|MicroMessenger/i.test(ua);
}

function isAndroid() {
  return /Android/i.test(navigator.userAgent || '');
}

/** Shown on touch devices held upright. A side-scrolling platformer needs
 * horizontal room: in portrait the visible slice of the world is roughly a
 * third of what the level design assumes, so the game offers instant virtual
 * landscape rotation (essential in Instagram's rotation-locked WebView),
 * physical rotation hints, or portrait fallback.
 *
 * Mounted directly on <body>, not in #ui-root, so screen transitions
 * (clearRoot) can never wipe it while it is still relevant. */
export function OrientationOverlay({ onVirtualLandscape, onDismiss }) {
  const phone = el('div', { class: 'ra-rotate-phone' }, [
    el('div', { class: 'ra-rotate-phone-screen' })
  ]);

  const actions = [
    el('button', {
      class: 'ra-btn ra-btn--primary ra-rotate-virtual',
      type: 'button',
      onclick: onVirtualLandscape
    }, t('rotate.virtualRotate'))
  ];

  if (isAndroid() && isInAppBrowser() && location.protocol.startsWith('http')) {
    const intentUrl = `intent://${location.host}${location.pathname}${location.search}#Intent;scheme=${location.protocol.replace(':', '')};action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
    actions.push(el('a', {
      class: 'ra-btn ra-btn--ghost ra-rotate-external',
      href: intentUrl,
      rel: 'noopener'
    }, t('rotate.openExternal')));
  }

  actions.push(el('button', {
    class: 'ra-btn ra-btn--ghost ra-rotate-dismiss',
    type: 'button',
    onclick: onDismiss
  }, t('rotate.dismiss')));

  return el('div', { class: 'ra-rotate', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('rotate.title') }, [
    el('div', { class: 'ra-rotate-inner' }, [
      phone,
      el('h2', { class: 'ra-rotate-title' }, t('rotate.title')),
      el('p', { class: 'ra-rotate-text' }, t('rotate.text')),
      el('div', { class: 'ra-rotate-actions' }, actions),
      isInAppBrowser() ? el('p', { class: 'ra-rotate-hint' }, t('rotate.inAppHint')) : null
    ])
  ]);
}
