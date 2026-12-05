import { el } from './dom.js';
import { setText } from './icons.js';
import { t } from '../i18n/index.js';

// The bar's label follows the boss's state, one set of words per phase
// (i18n: bossbar.*), with the boss's own name.
function labelFor(name, phase, state) {
  const p = Math.min(4, Math.max(1, phase));
  const n = name.toUpperCase();
  if (state === 'patrol' || !state) return p === 1 ? n : t(`bossbar.patrol${p}`, { name: n });
  return t(`bossbar.${state}${p}`, { name: n });
}

const PHASE_COLOR = { 1: '#fff', 2: '#ff5c5c', 3: '#ff2d4a', 4: '#ffd23f' };
const PHASE_BORDER = { 1: 'var(--frame-lt)', 2: '#ff5c5c', 3: '#ff2d4a', 4: '#ffd23f' };

export class BossBar {
  constructor() {
    this.pips = [];
    this.label = el('div', { class: 'ra-bossbar-label' }, '');
    this.pipRow = el('div', { class: 'ra-bossbar-pips' });

    // Positioned by CSS (.ra-bossbar) BELOW the HUD rather than inline at
    // top:14px, where it sat on top of the crystal/score readout — both were
    // centred at the top of the screen and overlapped during every boss fight.
    this.node = el('div', { class: 'ra-bossbar', role: 'status' }, [this.label, this.pipRow]);

    this._lastHealth = -1;
    this._lastState = '';
    this._lastPhase = 1;
  }

  update(boss, { canShoot = false } = {}) {
    if (boss.health !== this._lastHealth) {
      this.pipRow.innerHTML = '';
      for (let i = 0; i < boss.maxHealth; i++) {
        this.pipRow.appendChild(el('div', {
          class: `ra-bossbar-pip ${i < boss.health ? 'filled' : ''}`.trim()
        }));
      }
      this._lastHealth = boss.health;
    }
    const phase = boss.currentPhase || 1;
    if (boss.state !== this._lastState || phase !== this._lastPhase) {
      const name = boss.kind ? t(`boss.${boss.kind}`) : boss.name;
      const known = ['patrol', 'chargeTelegraph', 'charge', 'telegraph', 'attack', 'vulnerable', 'defeated'];
      let text = labelFor(name, phase, known.includes(boss.state) ? boss.state : 'patrol');
      // Tell the player exactly which attacks work right now: stomp and
      // blade always, the gun only when they actually have it.
      if (boss.state === 'vulnerable' && phase === 1) {
        text = canShoot ? t('bossbar.hitShoot') : t('bossbar.hit');
      }
      setText(this.label, text);
      this.label.style.color = !boss.defeated ? PHASE_COLOR[phase] : '#fff';
      this.node.style.borderColor = !boss.defeated ? PHASE_BORDER[phase] : 'var(--frame-lt)';
      this._lastState = boss.state;
      this._lastPhase = phase;
    }
    this.node.style.display = boss.defeated ? 'none' : 'block';
  }
}
