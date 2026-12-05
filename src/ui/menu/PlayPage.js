// Menu → Play: the illustrated map of the eight dimensions and, beside it,
// the card of the selected one (stars, record, time to beat, tokens, boss
// and reward) with the button that starts it.
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { WorldMap } from '../WorldMap.js';
import { formatClock } from '../HUD.js';
import { LEVELS } from '../../world/levels.js';
import { BOSS_NAMES } from '../../entities/bosses.js';
import { REWARD_TIERS } from '../../rewards/tiers.js';
import { t, pick } from '../../i18n/index.js';

const REWARD_BY_LEVEL = Object.fromEntries(Object.values(REWARD_TIERS).map((r) => [r.level, r]));

function clock(sec) {
  const tenths = Math.floor((sec % 1) * 10);
  return `${formatClock(sec)}.${tenths}`;
}

export function levelName(lvl) {
  return pick(lvl.nameI18n) || lvl.name;
}
export function levelSubtitle(lvl) {
  return pick(lvl.subtitleI18n) || lvl.subtitle;
}
export function bossKindOf(lvl) {
  return lvl.bossArena?.boss?.kind || lvl.boss?.kind || null;
}

export function PlayPage(app) {
  const save = app.save;
  const completed = save.data.completedGame || save.data.bestLevel > LEVELS.length;
  const upTo = Math.min(save.data.bestLevel, LEVELS.length);
  const firstTime = upTo === 1 && !save.data.levelStats?.[1]?.cleared && !save.data.heroName;
  let sel = Math.min(Math.max(1, app.selectedLevel || upTo), upTo);

  const nodes = LEVELS.map((lvl) => {
    const unlocked = lvl.id <= upTo;
    const stars = save.getStars(lvl.id).filter(Boolean).length;
    const boss = bossKindOf(lvl);
    const reward = REWARD_BY_LEVEL[lvl.id];
    const bits = [t('play.nodeLabel', { n: lvl.id, name: levelName(lvl), subtitle: levelSubtitle(lvl) })];
    if (unlocked) bits.push(t('play.nodeStars', { n: stars }));
    else bits.push(t('play.locked'));
    if (boss) bits.push(t('play.bossBadge', { boss: t(`boss.${boss}`) }));
    if (reward) bits.push(t('play.rewardBadge', { discount: reward.discount }));
    return { key: lvl.key, unlocked, done: lvl.id < upTo || completed, stars, boss: !!boss, reward: !!reward, label: bits.join('. ') };
  });

  const card = el('div', { class: 'ra-level-card2', 'aria-live': 'polite' });
  const startBtn = el('button', { class: 'ra-btn ra-btn--primary ra-start-btn', type: 'button' });
  const tutorialBtn = el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: () => app.tutorial() }, [icon('book'), ` ${t('play.tutorial')}`]);

  function renderCard() {
    const lvl = LEVELS[sel - 1];
    const unlocked = lvl.id <= upTo;
    const st = save.data.levelStats?.[lvl.id] || {};
    const stars = save.getStars(lvl.id);
    const boss = bossKindOf(lvl);
    const reward = REWARD_BY_LEVEL[lvl.id];
    const tokens = (save.data.tokens?.[lvl.id] || []).length;
    card.textContent = '';
    const badges = [];
    if (boss) badges.push(el('span', { class: 'ra-badge ra-badge--boss' }, [icon('skull'), ` ${t(`boss.${boss}`)}`]));
    if (reward) badges.push(el('span', { class: 'ra-badge ra-badge--gift' }, [icon('gift'), ` ${t('play.rewardShort', { discount: reward.discount })}`]));
    card.append(...[
      el('p', { class: 'ra-eyebrow' }, t('play.dimension', { n: lvl.id, total: LEVELS.length })),
      el('h2', { class: 'ra-card-title' }, levelName(lvl)),
      el('p', { class: 'ra-card-sub' }, levelSubtitle(lvl)),
      badges.length ? el('p', { class: 'ra-badges' }, badges) : null
    ].filter(Boolean));
    if (unlocked) {
      card.append(
        el('p', { class: 'ra-card-stars', 'aria-label': t('play.starsLabel', { n: stars.filter(Boolean).length }) },
          stars.map((on, i) => el('span', { class: `ra-card-star ${on ? 'on' : ''}`, title: t(`results.star${i}`) }, [icon(on ? 'star' : 'starEmpty')]))),
        el('dl', { class: 'ra-card-facts' }, [
          el('div', {}, [el('dt', {}, t('play.record')), el('dd', {}, Number.isFinite(st.bestTime) ? clock(st.bestTime) : '—')]),
          el('div', {}, [el('dt', {}, t('play.par')), el('dd', {}, formatClock(lvl.par))]),
          el('div', {}, [el('dt', {}, t('play.tokens')), el('dd', {}, [icon('token'), ` ${tokens}/${lvl.tokens?.length || 3}`])])
        ])
      );
    } else {
      card.append(el('p', { class: 'ra-card-locked' }, [icon('lock'), ` ${t('play.lockedHint')}`]));
    }
    // the start button
    startBtn.textContent = '';
    const name = levelName(lvl);
    const label = firstTime ? t('play.startNew') : sel === upTo && !completed ? t('play.continue', { name }) : t('play.replay', { name });
    startBtn.append(icon(sel === upTo && !completed ? 'play' : 'restart'), ` ${label}`);
    startBtn.disabled = !unlocked;
  }

  startBtn.addEventListener('click', () => app.start(sel));

  const map = WorldMap({
    painter: app.painter,
    nodes,
    current: upTo - 1,
    selected: sel - 1,
    skin: save.equippedSkin,
    onSelect: (i) => {
      sel = i + 1;
      app.selectedLevel = sel;
      app.preview?.(LEVELS[i]);
      app.sound?.('button');
      renderCard();
    }
  });
  renderCard();
  app.preview?.(LEVELS[sel - 1]);

  const info = [];
  if (completed) info.push(t('play.completed'));
  const totalStars = save.totalStars();
  info.push(t('play.totals', { stars: totalStars, max: LEVELS.length * 3, tokens: save.tokensEarned() }));

  const node = el('div', { class: 'ra-page ra-page--play' }, [
    el('h1', { class: 'ra-sr-only' }, t('menu.play')),
    el('div', { class: 'ra-play-grid' }, [
      el('div', { class: 'ra-play-map' }, [map.node, el('p', { class: 'ra-play-totals' }, [icon('star'), ` ${info.join(' · ')}`])]),
      el('div', { class: 'ra-play-side' }, [
        card,
        el('div', { class: 'ra-card-actions' }, [startBtn, firstTime ? tutorialBtn : null])
      ])
    ])
  ]);
  return { node, focusTarget: () => startBtn };
}
