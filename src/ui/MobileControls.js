import { el } from './dom.js';
import { icon } from './icons.js';
import { keyLabel } from './keys.js';
import { t } from '../i18n/index.js';

/** Pointer Events with capture: one code path for touch, pen and mouse, and
 * the button keeps receiving its own "up" even if the finger slides off it,
 * so a direction can never get stuck held down. */
function bindPress(btn, onDown, onUp) {
  let activePointer = null;
  const down = (e) => {
    e.preventDefault?.();
    if (activePointer !== null) return;
    activePointer = e.pointerId ?? 0;
    try { btn.setPointerCapture?.(activePointer); } catch { /* ignore */ }
    btn.classList.add('active');
    try { navigator.vibrate?.(8); } catch { /* not supported */ }
    onDown();
  };
  const up = (e) => {
    if (activePointer === null || (e.pointerId !== undefined && e.pointerId !== activePointer)) return;
    activePointer = null;
    btn.classList.remove('active');
    onUp();
  };
  btn.setAttribute('tabindex', '-1');
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('touchstart', (e) => { e.preventDefault?.(); }, { passive: false });
  btn.addEventListener('touchend', (e) => { e.preventDefault?.(); }, { passive: false });
  btn.addEventListener('dblclick', (e) => { e.preventDefault?.(); });
  btn.addEventListener('contextmenu', (e) => e.preventDefault?.());
}

export function MobileControls(input, hasDash = false, hasPound = false, { size = 'm', opacity = 0.85, swap = false } = {}) {
  const leftBtn = el('button', { class: 'ra-touch-btn', 'aria-label': t('actions.left') }, [icon('left')]);
  const rightBtn = el('button', { class: 'ra-touch-btn', 'aria-label': t('actions.right') }, [icon('right')]);
  const jumpBtn = el('button', { class: 'ra-touch-btn ra-touch-btn--jump', 'aria-label': t('actions.jump') }, [icon('jump')]);

  bindPress(leftBtn, () => input.setTouch('left', true), () => input.setTouch('left', false));
  bindPress(rightBtn, () => input.setTouch('right', true), () => input.setTouch('right', false));
  bindPress(jumpBtn, () => input.setTouch('jump', true), () => input.setTouch('jump', false));
  // ground pound: under the arrows, where the thumb already is
  const downBtn = hasPound ? el('button', { class: 'ra-touch-btn ra-touch-btn--down', 'aria-label': t('actions.down') }, [icon('down')]) : null;
  if (downBtn) bindPress(downBtn, () => input.setTouch('down', true), () => input.setTouch('down', false));

  const rightCluster = [jumpBtn];
  if (hasDash) {
    const dashBtn = el('button', { class: 'ra-touch-btn ra-touch-btn--dash', 'aria-label': t('actions.dash') }, [icon('dash')]);
    bindPress(dashBtn, () => input.setTouch('dash', true), () => input.setTouch('dash', false));
    rightCluster.unshift(dashBtn);
  }
  // Ranged shot — starts hidden; Game.js reveals it (querying
  // '.ra-touch-btn--shoot') when Player.abilities.ranged is on: the Tiratore
  // class, the tutorial, or the final boss arena.
  const shootBtn = el('button', { class: 'ra-touch-btn ra-touch-btn--shoot', 'aria-label': t('actions.shoot'), hidden: true }, [icon('shoot')]);
  bindPress(shootBtn, () => input.setTouch('shoot', true), () => input.setTouch('shoot', false));
  rightCluster.unshift(shootBtn);

  // Plasma blade — a base weapon from level 1 onward (Game._applyClassBonuses
  // grants it unconditionally), so unlike shoot it's visible from the start.
  const attackBtn = el('button', { class: 'ra-touch-btn ra-touch-btn--melee', 'aria-label': t('actions.attack') }, [icon('blade')]);
  bindPress(attackBtn, () => input.setTouch('attack', true), () => input.setTouch('attack', false));
  rightCluster.unshift(attackBtn);

  return el('div', {
    class: `ra-mobile-controls ra-mobile-controls--${size}${swap ? ' ra-mobile-controls--swap' : ''}`,
    style: `--touch-alpha:${Math.min(1, Math.max(0.3, opacity))};`
  }, [
    el('div', { class: 'ra-touch-pad' }, [leftBtn, downBtn, rightBtn]),
    el('div', { class: 'ra-touch-pad ra-touch-pad--right' }, rightCluster)
  ]);
}

/** The keyboard reminder shown for a few seconds when a level starts,
 * with the keys the player actually uses. */
export function TutorialHint(abilities = {}, keysFor = () => []) {
  const k = (a) => el('kbd', {}, keyLabel(keysFor(a)[0]));
  const items = [
    el('span', {}, [k('left'), k('right'), ` ${t('hint.move')}`]),
    el('span', {}, [k('jump'), ` ${abilities.doubleJump ? t('hint.jumpDouble') : t('hint.jump')}`]),
    el('span', {}, [`${t('hint.wallPre')} `, k('jump'), ` ${t('hint.wall')}`])
  ];
  if (abilities.pound) items.push(el('span', {}, [k('down'), ` ${t('hint.pound')}`]));
  items.push(el('span', {}, [k('attack'), ` ${t('hint.blade')}`]));
  if (abilities.dash) items.push(el('span', {}, [k('dash'), ` ${t('hint.dash')}`]));
  if (abilities.ranged) items.push(el('span', {}, [k('shoot'), ` ${t('hint.shoot')}`]));
  items.push(el('span', {}, [el('kbd', {}, 'ESC'), ` ${t('hint.pause')}`]));
  return el('div', { class: 'ra-tutorial', 'aria-hidden': 'true' }, items);
}
