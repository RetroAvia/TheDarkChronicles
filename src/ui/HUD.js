import { el } from './dom.js';
import { icon } from './icons.js';
import { t, fmtNum } from '../i18n/index.js';

/** m:ss for the level clock. */
export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export class HUD {
  constructor({ maxEnergy, onPause, showFullscreen = false }) {
    this.energyOrbs = Array.from({ length: maxEnergy }, () => el('span', { class: 'ra-energy-orb', 'aria-hidden': 'true' }, [icon('heart')]));
    this.energyBox = el('div', { class: 'ra-hud-energy', role: 'img', 'aria-label': t('hud.energy', { n: maxEnergy, max: maxEnergy }) }, this.energyOrbs);
    this.maxEnergy = maxEnergy;
    this.crystalLabel = el('span', {}, '0/0');
    this.levelLabel = el('span', { class: 'ra-hud-level' }, '');
    this.scoreLabel = el('span', { class: 'ra-hud-score' }, '0');
    this.timeLabel = el('span', { class: 'ra-hud-time' }, '0:00');
    // the level's three hidden tokens: found now, found on an earlier run, missing
    this.tokenPips = [0, 1, 2].map(() => el('span', { class: 'ra-hud-token' }, [icon('token')]));

    this.node = el('div', { class: 'ra-hud' }, [
      el('div', { class: 'ra-hud-group' }, [
        this.energyBox,
        this.levelLabel
      ]),
      el('div', { class: 'ra-hud-group ra-hud-crystals' }, [
        '💎', this.crystalLabel,
        el('span', { class: 'ra-hud-tokens', 'aria-label': t('hud.tokens') }, this.tokenPips),
        el('span', { class: 'ra-hud-sep', 'aria-hidden': 'true' }, '·'),
        '⏱️', this.timeLabel,
        el('span', { class: 'ra-hud-sep ra-hud-sep--score', 'aria-hidden': 'true' }, '·'),
        this.scoreLabel
      ]),
      el('div', { class: 'ra-hud-buttons' }, [
        showFullscreen ? HUD._fullscreenButton() : null,
        el('button', { class: 'ra-hud-pause', type: 'button', tabindex: '-1', onclick: onPause, 'aria-label': t('pause.title') }, '⏸')
      ])
    ]);

    this._last = { energy: -1, crystals: '', level: '', score: -1, time: '', tokens: '' };
  }

  /** Full screen on phones that allow it (Android Chrome): the browser bars
   * otherwise eat a big slice of an already short landscape screen. Hidden
   * where the API doesn't exist (iPhone Safari). */
  static _fullscreenButton() {
    const doc = document;
    if (!doc.fullscreenEnabled || !doc.documentElement?.requestFullscreen) return null;
    return el('button', {
      class: 'ra-hud-pause ra-hud-fullscreen',
      tabindex: '-1',
      'aria-label': t('hud.fullscreen'),
      onclick: () => {
        try {
          if (doc.fullscreenElement) doc.exitFullscreen?.();
          else doc.documentElement.requestFullscreen({ navigationUI: 'hide' })?.catch?.(() => {});
        } catch { /* not allowed here */ }
      }
    }, '⛶');
  }

  /** Re-triggers a CSS animation on `node` by removing then re-adding the
   * class on the next frame (a class that's already present won't restart
   * its animation just by being "set" again). */
  static _pop(node, cls) {
    node.classList.remove(cls);
    // eslint-disable-next-line no-unused-expressions
    void node.offsetWidth; // force reflow so the browser forgets the animation ran
    node.classList.add(cls);
  }

  /**
   * @param {object} s
   * @param {number} s.time    seconds on the level clock
   * @param {string[]} s.tokens 'found' | 'owned' | 'missing' for each token
   */
  update({ energy, maxEnergy, crystals, total, levelName, score, time = 0, tokens = [] }) {
    const clock = formatClock(time);
    if (clock !== this._last.time) {
      this.timeLabel.textContent = clock;
      this._last.time = clock;
    }
    const tk = tokens.join(',');
    if (tk !== this._last.tokens) {
      const before = this._last.tokens.split(',');
      this.tokenPips.forEach((pip, i) => {
        pip.hidden = i >= tokens.length;
        pip.dataset.state = tokens[i] || 'missing';
        if (before[i] && before[i] !== 'found' && tokens[i] === 'found') HUD._pop(pip, 'ra-anim-value-pop');
      });
      this._last.tokens = tk;
    }
    if (energy !== this._last.energy) {
      const lost = this._last.energy >= 0 && energy < this._last.energy;
      this.energyOrbs.forEach((orb, i) => orb.classList.toggle('empty', i >= energy));
      this.energyBox.setAttribute('aria-label', t('hud.energy', { n: energy, max: this.maxEnergy }));
      if (lost) HUD._pop(this.node, 'ra-anim-energy-shake');
      this._last.energy = energy;
    }
    const crystalText = `${crystals}/${total}`;
    if (crystalText !== this._last.crystals) {
      const gained = this._last.crystals !== '' && crystals > Number(this._last.crystals.split('/')[0] || 0);
      this.crystalLabel.textContent = crystalText;
      if (gained) HUD._pop(this.crystalLabel, 'ra-anim-value-pop');
      this._last.crystals = crystalText;
    }
    if (levelName !== this._last.level) {
      this.levelLabel.textContent = levelName;
      this._last.level = levelName;
    }
    if (score !== this._last.score) {
      const gained = this._last.score >= 0 && score > this._last.score;
      this.scoreLabel.textContent = fmtNum(score);
      if (gained) HUD._pop(this.scoreLabel, 'ra-anim-value-pop');
      this._last.score = score;
    }
  }
}
