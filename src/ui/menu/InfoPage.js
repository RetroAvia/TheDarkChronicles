// Menu → Info: how to play (with the player's own keys), the rules in
// short, the playable tutorial, "report a problem", credits and privacy.
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { keysText } from '../keys.js';
import { INSTAGRAM_URL, INSTAGRAM_HANDLE, RETROAVIA_SITE_URL } from '../../rewards/rewards.js';
import { APP_VERSION } from '../../version.js';
import { t } from '../../i18n/index.js';

/** The controls, as a definition list, with the keys actually in use. */
export function ControlsList(app) {
  const k = (a) => keysText(app.keysFor(a));
  const rows = [
    ['move', `${k('left')} · ${k('right')}`, t('howto.move')],
    ['jump', k('jump'), t('howto.jump')],
    ['wall', k('jump'), t('howto.wall')],
    ['dash', k('dash'), t('howto.dash')],
    ['pound', k('down'), t('howto.pound')],
    ['blade', k('attack'), t('howto.blade')],
    ['shoot', k('shoot'), t('howto.shoot')],
    ['pause', `${k('pause')} · ESC`, t('howto.pause')]
  ];
  return el('dl', { class: 'ra-controls' }, rows.map(([ic, keys, text]) => el('div', { class: 'ra-controls-row' }, [
    el('dt', {}, [icon(ic), ' ', el('kbd', { class: 'ra-kbd' }, keys)]),
    el('dd', {}, text)
  ])));
}

export function HowToContent(app) {
  return el('div', { class: 'ra-howto2' }, [
    el('h2', { class: 'ra-section-title' }, [icon('keyboard'), ` ${t('info.keyboard')}`]),
    ControlsList(app),
    el('p', { class: 'ra-text ra-text--small' }, [icon('gamepad'), ` ${t('howto.gamepad')}`]),
    el('p', { class: 'ra-text ra-text--small' }, [icon('phone'), ` ${t('howto.touch')}`]),
    el('h2', { class: 'ra-section-title' }, [icon('star'), ` ${t('info.rules')}`]),
    el('ul', { class: 'ra-rules' }, t('howto.rules').map((r) => el('li', {}, r)))
  ]);
}

export function InfoPage(app) {
  const node = el('div', { class: 'ra-page ra-page--info' }, [
    el('h1', { class: 'ra-page-title' }, [icon('info'), ` ${t('info.title')}`]),
    el('div', { class: 'ra-row ra-row--wrap' }, [
      el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: () => app.tutorial() }, [icon('book'), ` ${t('play.tutorial')}`]),
      el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: () => app.feedback() }, [icon('chat'), ` ${t('info.report')}`])
    ]),
    HowToContent(app),
    el('h2', { class: 'ra-section-title' }, [icon('heart'), ` ${t('info.creditsTitle')}`]),
    el('p', { class: 'ra-text ra-text--small' }, t('info.credits')),
    el('h2', { class: 'ra-section-title' }, [icon('shield'), ` ${t('info.privacyTitle')}`]),
    el('p', { class: 'ra-text ra-text--small' }, t('info.privacy')),
    el('a', { class: 'ra-menu-social', href: RETROAVIA_SITE_URL, target: '_blank', rel: 'noopener noreferrer' }, [icon('globe'), ` ${t('info.site')}`]),
    el('a', { class: 'ra-menu-social', href: INSTAGRAM_URL, target: '_blank', rel: 'noopener noreferrer' }, [icon('camera'), ` ${t('info.instagram', { handle: `@${INSTAGRAM_HANDLE}` })}`]),
    el('p', { class: 'ra-version' }, `The Dark Chronicles · v${APP_VERSION}`)
  ]);
  return { node, focusTarget: () => node.querySelector('.ra-btn') };
}
