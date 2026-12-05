// The main menu: a column of pages (Play, Hero, Leaderboard, Rewards,
// Settings, Info) beside the page itself. Switch pages by clicking, with
// Q / E or PAGE UP / PAGE DOWN, or LB / RB on a gamepad; ESC (B) goes back
// to the title screen.
import { el, focusPrimary } from '../dom.js';
import { icon } from '../icons.js';
import { t } from '../../i18n/index.js';
import { PlayPage } from './PlayPage.js';
import { HeroPage } from './HeroPage.js';
import { BoardPage } from './BoardPage.js';
import { RewardsPage } from './RewardsPage.js';
import { SettingsPanel } from './SettingsPanel.js';
import { InfoPage } from './InfoPage.js';

export const PAGES = [
  { id: 'play', icon: 'play', build: PlayPage },
  { id: 'hero', icon: 'shirt', build: HeroPage },
  { id: 'board', icon: 'podium', build: BoardPage },
  { id: 'rewards', icon: 'gift', build: RewardsPage },
  { id: 'settings', icon: 'settings', build: SettingsPanel },
  { id: 'info', icon: 'info', build: InfoPage }
];

const PREV_KEYS = new Set(['KeyQ', 'PageUp']);
const NEXT_KEYS = new Set(['KeyE', 'PageDown']);

/**
 * @param {object} app  what the pages need from the game (see Game._menuApp)
 * @param {string} [page]  page to open
 */
export function Menu(app, page = 'play') {
  let current = PAGES.find((p) => p.id === page) ? page : 'play';
  let pageCtl = null;

  const tabs = PAGES.map((p) => el('button', {
    class: 'ra-nav-tab',
    type: 'button',
    id: `ra-tab-${p.id}`,
    'aria-controls': 'ra-menu-page',
    onclick: () => show(p.id, true)
  }, [icon(p.icon), el('span', { class: 'ra-nav-label' }, t(`menu.${p.id}`))]));

  const pageBox = el('section', { class: 'ra-menu-page', id: 'ra-menu-page', tabindex: '-1' });
  const nav = el('nav', { class: 'ra-nav', 'aria-label': t('menu.navLabel') }, [
    el('p', { class: 'ra-nav-logo', 'aria-hidden': 'true' }, [icon('crystal')]),
    ...tabs,
    el('p', { class: 'ra-nav-hint', 'aria-hidden': 'true' }, t('menu.pageHint'))
  ]);
  const panel = el('div', { class: 'ra-panel ra-panel--menu2' }, [nav, pageBox]);
  const node = el('div', { class: 'ra-screen ra-screen--menu', 'data-nav': 'spatial' }, panel);

  function show(id, focusPage = false) {
    const def = PAGES.find((p) => p.id === id);
    if (!def) return;
    pageCtl?.leave?.();
    current = id;
    app.onPage?.(id);
    tabs.forEach((tab, i) => {
      const on = PAGES[i].id === id;
      tab.classList.toggle('selected', on);
      if (on) tab.setAttribute('aria-current', 'page'); else tab.removeAttribute('aria-current');
    });
    pageBox.textContent = '';
    pageBox.setAttribute('aria-labelledby', `ra-tab-${id}`);
    pageCtl = def.build(app, { rerender: () => show(current, false) });
    pageBox.append(pageCtl.node);
    pageBox.scrollTop = 0;
    if (focusPage) {
      if (app.keyboard()) focusPrimary(pageCtl.focusTarget?.() || pageBox, true);
    }
  }

  function step(dir) {
    const i = PAGES.findIndex((p) => p.id === current);
    const next = PAGES[(i + dir + PAGES.length) % PAGES.length];
    app.sound?.('button');
    show(next.id, true);
    tabs[PAGES.indexOf(next)].focus();
  }

  // Listened on the whole document, not on the menu: Safari does not focus a
  // button clicked with the mouse, so after a click the keys would land on
  // <body> and Q / E / ESC would do nothing. Removed as soon as the menu is
  // gone (on the next key press).
  const onKey = (e) => {
    if (!node.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.defaultPrevented || document.querySelector('.ra-screen--over')) return;   // a dialog above has the keys
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable || app.capturing?.()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (PREV_KEYS.has(e.code)) { e.preventDefault(); step(-1); }
    else if (NEXT_KEYS.has(e.code)) { e.preventDefault(); step(1); }
    else if (e.key === 'Escape') { e.preventDefault(); app.back(); }
  };
  document.addEventListener('keydown', onKey);
  node.addEventListener('ra-page', (e) => step(e.detail));
  node.addEventListener('ra-back', () => app.back());

  show(current, false);
  if (app.keyboard()) focusPrimary(pageCtl.focusTarget?.() || tabs[0], true);

  return {
    node,
    get page() { return current; },
    refresh: () => show(current, false),
    show
  };
}
