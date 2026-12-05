// Menu → Leaderboard: the best times of the week for each dimension, the
// hall of fame of its past champions (first place when a week closes), the
// switch to take part, and the player code that proves a name is yours.
// Champions win glory only — no draws, no prizes (see docs/LANCIO.md).
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { LEVELS } from '../../world/levels.js';
import { levelName } from './PlayPage.js';
import { playerCode } from '../../online/leaderboard.js';
import { INSTAGRAM_HANDLE } from '../../rewards/rewards.js';
import { t, ordinal, locale } from '../../i18n/index.js';

/** Hall of fame rows shown for one dimension. */
const HALL_ROWS = 6;

/** "2026-09-21" → "21 set" / "21 Sept". */
export function formatDay(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function formatMs(ms) {
  const tt = Math.max(0, ms) / 1000;
  const m = Math.floor(tt / 60), s = Math.floor(tt % 60), d = Math.floor((tt % 1) * 10);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

export function BoardPage(app) {
  const { leaderboard, save } = app;
  const upTo = Math.min(save.data.bestLevel, LEVELS.length);
  let level = Math.min(app.selectedLevel || 1, LEVELS.length);

  const list = el('ol', { class: 'ra-board', 'aria-live': 'polite' });
  const weekLabel = el('p', { class: 'ra-board-week' }, '');
  const hallTitle = el('h2', { class: 'ra-section-title ra-hall-title' });
  const hallList = el('ol', { class: 'ra-board ra-hall' });
  let hall = null;
  const tabs = LEVELS.map((l) => el('button', {
    class: 'ra-board-tab',
    type: 'button',
    'aria-pressed': l.id === level ? 'true' : 'false',
    'aria-label': `${l.id}. ${levelName(l)}`,
    onclick: () => { level = l.id; load(); }
  }, String(l.id)));

  const optIn = el('input', { type: 'checkbox', id: 'ra-board-optin' });
  optIn.checked = save.data.leaderboard.optIn === true;
  const code = playerCode(save.data.leaderboard.player);
  const codeBox = el('div', {}, code
    ? [el('p', { class: 'ra-player-code' }, [t('board.yourCode'), ' ', el('strong', {}, code)]), el('p', { class: 'ra-hint-line ra-hint-left' }, t('board.codeHint'))]
    : el('p', { class: 'ra-player-code' }, t('board.noCodeYet')));
  optIn.addEventListener('change', () => save.setLeaderboard({ optIn: optIn.checked }));

  /** The champions of the chosen dimension, newest week first. */
  function renderHall() {
    hallTitle.textContent = '';
    hallTitle.append(icon('crown'), ` ${t('board.hallTitle', { name: levelName(LEVELS[level - 1]) })}`);
    hallList.textContent = '';
    const rows = (hall?.weeks || [])
      .map((w) => ({ w, c: w.champions?.find((c) => c.level === level) }))
      .filter((r) => r.c)
      .slice(0, HALL_ROWS);
    if (!rows.length) { hallList.append(el('li', { class: 'ra-board-empty' }, t('board.hallEmpty'))); return; }
    for (const { w, c } of rows) {
      hallList.append(el('li', { class: `ra-board-row ra-hall-row ${c.me ? 'me' : ''}`.trim() }, [
        el('span', { class: 'ra-hall-week' }, formatDay(w.weekStart)),
        el('span', { class: 'ra-board-name' }, c.me ? `${c.name} (${t('board.you')})` : c.name),
        el('span', { class: 'ra-board-time' }, formatMs(c.time))
      ]));
    }
  }

  async function load() {
    tabs.forEach((tb, i) => tb.setAttribute('aria-pressed', LEVELS[i].id === level ? 'true' : 'false'));
    renderHall();
    list.textContent = '';
    list.append(el('li', { class: 'ra-board-empty' }, t('board.loading')));
    const data = await leaderboard.top(level);
    if (!node.isConnected) return;
    list.textContent = '';
    const name = levelName(LEVELS[level - 1]);
    if (!data) {
      weekLabel.textContent = name;
      list.append(el('li', { class: 'ra-board-empty' }, t('board.unreachable')));
      return;
    }
    weekLabel.textContent = `${name} · ${data.weekStart ? t('board.weekOf', { date: formatDay(data.weekStart) }) : t('board.thisWeek')}`;
    if (!data.entries?.length) list.append(el('li', { class: 'ra-board-empty' }, t('board.empty')));
    data.entries?.forEach((e, i) => {
      const label = e.me ? `${e.name} (${t('board.you')})` : e.name;
      list.append(el('li', { class: `ra-board-row ${e.me ? 'me' : ''} ${i === 0 ? 'lead' : ''}`.replace(/\s+/g, ' ').trim() }, [
        el('span', { class: 'ra-board-rank' }, ordinal(i + 1)),
        // first place wears the crown: it becomes the champion if it holds until Monday
        el('span', { class: 'ra-board-name' }, i === 0 ? [label, ' ', icon('crown'), el('span', { class: 'ra-sr-only' }, ` (${t('board.leader')})`)] : label),
        el('span', { class: 'ra-board-time' }, formatMs(e.time))
      ]));
    });
    if (data.me && data.me.rank > (data.entries?.length || 0)) {
      list.append(el('li', { class: 'ra-board-row me' }, [
        el('span', { class: 'ra-board-rank' }, ordinal(data.me.rank)),
        el('span', { class: 'ra-board-name' }, t('board.you')),
        el('span', { class: 'ra-board-time' }, formatMs(data.me.time))
      ]));
    }
  }

  const off = el('p', { class: 'ra-text' }, t('board.off'));
  const body = el('div', { class: 'ra-board-body' }, [
    el('div', { class: 'ra-board-tabs', role: 'group', 'aria-label': t('board.pickLevel') }, tabs),
    weekLabel,
    list,
    hallTitle,
    hallList
  ]);
  body.hidden = true;
  off.hidden = true;

  const node = el('div', { class: 'ra-page ra-page--board' }, [
    el('h1', { class: 'ra-page-title' }, [icon('podium'), ` ${t('board.title')}`]),
    el('p', { class: 'ra-text' }, t('board.intro')),
    off,
    body,
    el('label', { class: 'ra-board-optin', for: 'ra-board-optin' }, [optIn, ` ${t('board.optIn')}`]),
    el('div', { class: 'ra-champion' }, [
      el('h2', { class: 'ra-section-title' }, [icon('crown'), ` ${t('board.championTitle')}`]),
      el('p', { class: 'ra-text' }, t('board.championText', { handle: `@${INSTAGRAM_HANDLE}` })),
      codeBox
    ]),
    upTo < 2 && !save.data.levelStats?.[1]?.cleared ? el('p', { class: 'ra-hint-line ra-hint-left' }, t('board.firstClear')) : null
  ]);

  leaderboard.ready.then((on) => {
    if (!node.isConnected) return;
    if (on) {
      body.hidden = false;
      load();
      leaderboard.hall().then((h) => { hall = h; if (node.isConnected) renderHall(); });
    } else off.hidden = false;
  });
  return { node, focusTarget: () => tabs[level - 1] };
}
