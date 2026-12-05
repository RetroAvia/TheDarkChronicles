// End-of-level results: the three stars, the time against the par, crystals,
// the hidden tokens and — when the weekly leaderboard is on — the player's
// rank of the week. Shown between the level and its outro story.
import { el, focusPrimary } from './dom.js';
import { icon } from './icons.js';
import { formatClock } from './HUD.js';
import { t, tn, fmtNum } from '../i18n/index.js';

/** The three stars, in the current language. */
export function starLabels() {
  return [t('results.star0'), t('results.star1'), t('results.star2')];
}

export function formatSeconds(sec) {
  if (!Number.isFinite(sec)) return '—';
  const tenths = Math.floor((sec % 1) * 10);
  return `${formatClock(sec)}.${tenths}`;
}

/**
 * @param {object} p
 * @param {string} p.levelName
 * @param {boolean[]} p.stars      earned on this run
 * @param {boolean[]} p.newStars   earned for the first time on this run
 * @param {boolean[]} p.bestStars  best ever (after this run)
 * @param {number} p.time          seconds
 * @param {number} p.par           seconds (the time to beat for the third star)
 * @param {number|null} p.bestTime personal record (after this run)
 * @param {boolean} p.newRecord
 * @param {number} p.crystals / p.totalCrystals
 * @param {string[]} p.tokens      'found' | 'owned' | 'missing'
 * @param {number} p.newTokens     tokens found for the first time (bosses included)
 * @param {number} p.score
 * @param {() => void} [p.onShare] makes the shareable picture of this result
 * @returns {{node: HTMLElement, setRank: (text: string, tone?: string) => void, askOptIn: (name: string, onAnswer: (yes: boolean) => void) => void}}
 */
export function LevelResults({
  levelName, stars, newStars, bestStars, time, par, bestTime, newRecord,
  crystals, totalCrystals, tokens, newTokens = 0, score, keyboard = false, onContinue, onShare = null
}) {
  const labels = starLabels();
  const starRow = el('div', { class: 'ra-stars', role: 'list', 'aria-label': t('results.starsLabel') },
    labels.map((label, i) => {
      const got = !!stars[i];
      const best = !!bestStars[i];
      const state = got ? (newStars[i] ? 'new' : 'got') : best ? 'best' : 'empty';
      const sr = got ? (newStars[i] ? t('results.starNew') : t('results.starGot')) : best ? t('results.starBest') : t('results.starMissing');
      return el('div', { class: `ra-star ra-star--${state}`, role: 'listitem', 'aria-label': `${label}: ${sr}`, style: `animation-delay:${0.25 + i * 0.28}s;` }, [
        el('span', { class: 'ra-star-icon' }, [icon(got || best ? 'star' : 'starEmpty')]),
        el('span', { class: 'ra-star-label', 'aria-hidden': 'true' }, label)
      ]);
    }));

  const tokenPips = el('span', { class: 'ra-result-tokens', 'aria-label': t('results.tokensState', { found: tokens.filter((x) => x !== 'missing').length, total: tokens.length }) },
    tokens.map((s) => el('span', { class: 'ra-hud-token', 'data-state': s, 'aria-hidden': 'true' }, [icon('token')])));
  const rows = [
    ['clock', t('results.time'), `${formatSeconds(time)}${newRecord ? `  · ${t('results.record')}` : ''}`,
      `${t('results.par', { par: formatClock(par) })}${bestTime ? ` · ${t('results.best', { time: formatSeconds(bestTime) })}` : ''}`],
    ['crystal', t('results.crystals'), `${crystals}/${totalCrystals}`, crystals >= totalCrystals ? t('results.allCrystals') : tn('results.missing', totalCrystals - crystals)],
    ['token', t('results.tokens'), tokenPips, newTokens > 0 ? t('results.newTokens', { n: newTokens }) : tokens.every((x) => x !== 'missing') ? t('results.allTokens') : t('results.findTokens')],
    ['star', t('common.score'), fmtNum(score), '']
  ];
  const grid = el('div', { class: 'ra-result-grid' }, rows.map(([ic, label, value, note], i) =>
    el('div', { class: 'ra-result-row ra-anim-slide-up', style: `animation-delay:${0.9 + i * 0.08}s;` }, [
      el('span', { class: 'ra-result-label' }, [icon(ic), ' ', label]),
      el('span', { class: 'ra-result-value' }, value),
      el('span', { class: 'ra-result-note' }, note)
    ])));

  const rankSlot = el('div', { class: 'ra-rank', hidden: true, role: 'status' });
  const continueBtn = el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: () => onContinue?.() }, [icon('play'), ` ${t('common.continue')}`]);
  const shareBtn = onShare ? el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: () => onShare() }, [icon('share'), ` ${t('share.button')}`]) : null;

  const panel = el('div', { class: 'ra-panel ra-panel--results' }, [
    el('p', { class: 'ra-eyebrow' }, t('results.eyebrow')),
    el('h2', { class: 'ra-title' }, levelName),
    starRow,
    grid,
    rankSlot,
    el('div', { class: 'ra-row' }, [shareBtn, continueBtn])
  ]);
  const node = el('div', { class: 'ra-screen', 'data-nav': 'spatial' }, panel);
  focusPrimary(continueBtn, keyboard);

  return {
    node,
    setRank(text, tone = '') {
      rankSlot.hidden = !text;
      rankSlot.className = `ra-rank ${tone ? `ra-rank--${tone}` : ''}`.trim();
      rankSlot.textContent = '';
      rankSlot.append(icon('podium'), ' ', text);
    },
    /** One-time question: show the hero's name on the weekly leaderboard? */
    askOptIn(name, onAnswer) {
      rankSlot.hidden = false;
      rankSlot.className = 'ra-rank ra-rank--ask';
      rankSlot.textContent = '';
      const yes = el('button', { class: 'ra-btn ra-btn--small', type: 'button', onclick: () => onAnswer(true) }, t('results.optInYes'));
      const no = el('button', { class: 'ra-btn ra-btn--small ra-btn--ghost', type: 'button', onclick: () => onAnswer(false) }, t('results.optInNo'));
      rankSlot.append(
        el('p', {}, [icon('podium'), ' ', t('results.optInAsk', { name })]),
        el('div', { class: 'ra-row' }, [yes, no])
      );
    }
  };
}
