import { el, copyText, focusPrimary, mount, asDialog } from './dom.js';
import { icon } from './icons.js';
import { formatTime } from '../utils/math.js';
import { showToast } from './Toast.js';
import { INSTAGRAM_URL, INSTAGRAM_HANDLE, REWARD_EMAIL, buildRewardMailto, buildRewardGmailUrl } from '../rewards/rewards.js';
import { GFX } from '../core/quality.js';
import { t, fmtNum } from '../i18n/index.js';
import { SettingsPanel } from './menu/SettingsPanel.js';
import { HowToContent } from './menu/InfoPage.js';
import { HeroFields } from './menu/HeroPage.js';

/** A small, self-contained fireworks canvas for the victory screen — kept
 * separate from the in-game ParticleSystem and self-terminating: the loop
 * checks canvas.isConnected every frame and simply stops once clearRoot()
 * removes the modal, so nothing needs to call back in to tear this down.
 * Skipped entirely when the OS asks for reduced motion. */
function createVictoryFX() {
  if (GFX.reduceMotion) return null;
  const canvas = el('canvas', { class: 'ra-victory-fx', 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');
  const colors = ['#8cf4ff', '#c9a8ff', '#9dffcf', '#ffd23f', '#ff7cc0', '#fff8ec'];
  let particles = [];
  let lastBurst = 0;
  let lastFrameTime = null;

  function resize() {
    const rect = canvas.parentElement?.getBoundingClientRect();
    canvas.width = rect ? rect.width : window.innerWidth;
    canvas.height = rect ? rect.height : window.innerHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  function spawnBurst() {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height * 0.55 + 20;
    const color = colors[Math.floor(Math.random() * colors.length)];
    const count = Math.round(30 * GFX.particles);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const speed = 80 + Math.random() * 130;
      particles.push({
        x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: 0, maxLife: 0.8 + Math.random() * 0.6,
        size: 2 + Math.random() * 2.2, color
      });
    }
  }

  function frame(now) {
    if (!canvas.isConnected) { window.removeEventListener('resize', resize); return; }
    if (lastFrameTime == null) lastFrameTime = now;
    const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
    lastFrameTime = now;
    if (now - lastBurst > 600) { spawnBurst(); lastBurst = now; }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
      p.vy += 170 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      // square "pixels", snapped to a 3px grid like the game itself
      const t = p.life / p.maxLife;
      ctx.globalAlpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      ctx.fillStyle = p.color;
      const s = t < 0.5 ? 6 : 3;
      ctx.fillRect(Math.round(p.x / 3) * 3, Math.round(p.y / 3) * 3, s, s);
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return canvas;
}

/** In-game replacement for the browser's confirm(): same look as the rest of
 * the game, and it can't be blocked or styled away by the browser. */
export function ConfirmModal({ title, text, confirmLabel = null, cancelLabel = null, onConfirm, onCancel, keyboard = false }) {
  const cancelBtn = el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: () => { close(); onCancel?.(); } }, cancelLabel || t('common.cancel'));
  const panel = el('div', { class: 'ra-panel ra-panel--small', role: 'alertdialog' }, [
    el('h2', { class: 'ra-title' }, title),
    el('p', { class: 'ra-text ra-center' }, text),
    el('div', { class: 'ra-row' }, [
      cancelBtn,
      el('button', { class: 'ra-btn ra-btn--danger', type: 'button', onclick: () => { close(); onConfirm?.(); } }, confirmLabel || t('common.confirm'))
    ])
  ]);
  const node = el('div', { class: 'ra-screen ra-screen--over' }, panel);
  mount(node);
  const close = asDialog(node, { label: title, keyboard, initial: cancelBtn });
  return node;
}

/** Settings over the pause menu (the same panel as the menu page). */
export function SettingsModal({ app, onClose, keyboard = false }) {
  let ctl = null;
  const holder = el('div', { class: 'ra-modal-scroll' });
  const build = () => {
    holder.textContent = '';
    ctl = SettingsPanel(app, { rerender: build, inGame: true });
    holder.append(ctl.node);
  };
  build();
  const doneBtn = el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: () => close() }, [icon('check'), ` ${t('common.done')}`]);
  const panel = el('div', { class: 'ra-panel ra-panel--settings-modal' }, [holder, doneBtn]);
  const node = el('div', { class: 'ra-screen ra-screen--over', 'data-nav': 'spatial' }, panel);
  mount(node);
  const close = asDialog(node, { label: t('menu.settings'), onClose, keyboard, initial: doneBtn });
  return node;
}

/** How to play, over the pause menu. */
export function HowToModal({ app, onClose, keyboard = false }) {
  const doneBtn = el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: () => close() }, t('howto.gotIt'));
  const panel = el('div', { class: 'ra-panel ra-panel--settings-modal' }, [
    el('div', { class: 'ra-modal-scroll' }, [el('h1', { class: 'ra-page-title' }, [icon('question'), ` ${t('howto.title')}`]), HowToContent(app)]),
    doneBtn
  ]);
  const node = el('div', { class: 'ra-screen ra-screen--over', 'data-nav': 'spatial' }, panel);
  mount(node);
  const close = asDialog(node, { label: t('howto.title'), onClose, keyboard, initial: doneBtn });
  return node;
}

/** Before the very first game: the hero's name and class. */
export function NewHeroModal({ save, onGo, keyboard = false }) {
  const fields = HeroFields(save, { idPrefix: 'ra-newhero' });
  const goBtn = el('button', {
    class: 'ra-btn ra-btn--primary', type: 'button',
    onclick: () => {
      const name = fields.name || t('common.explorer');
      save.setHeroName(name);
      save.setClass(fields.classId);
      close();
      onGo(name, fields.classId);
    }
  }, [icon('rocket'), ` ${t('newHero.go')}`]);
  const panel = el('div', { class: 'ra-panel ra-panel--newhero' }, [
    el('p', { class: 'ra-eyebrow' }, t('newHero.eyebrow')),
    el('h2', { class: 'ra-title' }, t('newHero.title')),
    fields.node,
    el('p', { class: 'ra-hint-line' }, t('hero.classNote')),
    goBtn
  ]);
  const node = el('div', { class: 'ra-screen ra-screen--over', 'data-nav': 'spatial' }, panel);
  mount(node);
  fields.nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); goBtn.click(); } });
  const close = asDialog(node, { label: t('newHero.title'), keyboard: true, initial: fields.nameInput });
  void keyboard;
  return node;
}

export function PauseMenu({ onResume, onRestart, onHome, onSettings, onHowTo, keyboard = false }) {
  const resumeBtn = el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: onResume }, [icon('play'), ` ${t('pause.resume')}`]);
  const panel = el('div', { class: 'ra-panel ra-panel--small ra-center', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('pause.title') }, [
    el('h2', { class: 'ra-title' }, [icon('pause'), ` ${t('pause.title')}`]),
    resumeBtn,
    el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: onSettings }, [icon('settings'), ` ${t('menu.settings')}`]),
    el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: onHowTo }, [icon('question'), ` ${t('howto.title')}`]),
    el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: onRestart }, [icon('restart'), ` ${t('pause.restart')}`]),
    el('button', { class: 'ra-btn ra-btn--danger', type: 'button', onclick: onHome }, [icon('home'), ` ${t('pause.home')}`]),
    el('p', { class: 'ra-hint-line' }, t('pause.hint'))
  ]);
  const node = el('div', { class: 'ra-screen ra-screen--pause', 'data-nav': 'spatial' }, panel);
  node.addEventListener('ra-back', () => onResume());
  focusPrimary(resumeBtn, keyboard);
  return node;
}

/** Deliberately its own small, distinct celebration — NOT the full victory
 * fireworks treatment GameCompleteModal gets — so that spectacle stays
 * unique to actually finishing the real campaign. */
export function TutorialCompleteModal({ onHome, keyboard = false }) {
  const btn = el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: onHome }, [icon('home'), ` ${t('tutorialDone.home')}`]);
  const panel = el('div', { class: 'ra-panel ra-center' }, [
    el('div', { class: 'ra-victory-trophy' }, [icon('book')]),
    el('h2', { class: 'ra-modal-title success' }, t('tutorialDone.title')),
    el('p', { class: 'ra-text ra-center ra-good' }, t('tutorialDone.moves')),
    el('p', { class: 'ra-text ra-center' }, t('tutorialDone.ready')),
    btn
  ]);
  focusPrimary(btn, keyboard);
  return el('div', { class: 'ra-screen' }, panel);
}

/** The reward screen. Returns a small controller rather than a bare node,
 * because the code may still be on its way from the server when it opens:
 * setLoading() → setCode(code) or setError(). */
export function RewardModal({ level, maxLevel, code = null, discount, minimum, score, heroName, isNew = true, onRetry, onContinue, onTrack, keyboard = false }) {
  const isFinal = level >= maxLevel;
  let current = code;

  const codeValue = el('span', { class: 'ra-reward-code-value' }, code || '');
  const copyBtn = el('button', {
    class: 'ra-reward-copy', type: 'button',
    onclick: async () => {
      if (!current) return;
      const ok = await copyText(current);
      showToast(ok ? `✅ ${t('rewards.copied')}` : t('rewards.copyManual'));
      if (ok) onTrack?.('code_copied');
    }
  }, [icon('copy'), ` ${t('common.copy')}`]);
  const codeBox = el('div', { class: 'ra-reward-code', role: 'status' }, [codeValue, copyBtn]);

  const statusLine = el('p', { class: 'ra-text ra-note ra-reward-status', hidden: true }, '');
  const retryBtn = el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', hidden: true, onclick: () => onRetry?.() }, [icon('restart'), ` ${t('reward.retry')}`]);

  // Primary redemption path: the code is applied by hand after the player
  // emails it, so the modal opens a pre-filled message. Gmail on the web and
  // "copy address" cover computers with no mail app, where mailto: does nothing.
  const mailLink = el('a', { class: 'ra-btn ra-btn--primary ra-btn--link', href: '#', onclick: () => onTrack?.('code_email') }, [icon('mail'), ` ${t('reward.send')}`]);
  const gmailLink = el('a', { class: 'ra-btn ra-btn--ghost ra-btn--link', href: '#', target: '_blank', rel: 'noopener noreferrer', onclick: () => onTrack?.('code_gmail') }, t('reward.gmail'));
  const copyMailBtn = el('button', {
    class: 'ra-btn ra-btn--ghost', type: 'button',
    onclick: async () => {
      const ok = await copyText(REWARD_EMAIL);
      showToast(ok ? `✅ ${t('rewards.addressCopied', { email: REWARD_EMAIL })}` : REWARD_EMAIL);
    }
  }, [icon('copy'), ` ${t('reward.copyAddress')}`]);
  const actions = el('div', { class: 'ra-reward-actions' }, [
    mailLink,
    el('div', { class: 'ra-row' }, [gmailLink, copyMailBtn])
  ]);

  const continueBtn = el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: onContinue }, [icon(isFinal ? 'flag' : 'arrowRight'), ` ${isFinal ? t('reward.toFinale') : t('reward.continue')}`]);
  const panel = el('div', { class: 'ra-panel' }, [
    el('h2', { class: 'ra-modal-title success' }, [icon('gift'), ` ${isNew ? t('reward.titleNew') : t('reward.titleAgain')}`]),
    !isNew ? el('p', { class: 'ra-text ra-note' }, t('reward.sameCode')) : null,
    codeBox,
    statusLine,
    retryBtn,
    el('p', { class: 'ra-reward-line' }, t('reward.line', { discount, minimum })),
    actions,
    el('p', { class: 'ra-text ra-note' }, t('reward.howTo', { email: REWARD_EMAIL })),
    el('a', { class: 'ra-menu-social', href: INSTAGRAM_URL, target: '_blank', rel: 'noopener noreferrer' }, [icon('camera'), ` ${t('reward.instagram', { handle: `@${INSTAGRAM_HANDLE}` })}`]),
    el('p', { class: 'ra-reward-score' }, [`${t('common.score')}: `, el('strong', {}, fmtNum(score))]),
    continueBtn
  ]);
  const node = el('div', { class: 'ra-screen' }, panel);

  function setCode(value) {
    current = value;
    codeValue.textContent = value;
    codeBox.classList.remove('is-loading', 'is-error');
    copyBtn.disabled = false;
    statusLine.hidden = true;
    retryBtn.hidden = true;
    const details = { code: value, discount, minimum, heroName, level };
    mailLink.setAttribute('href', buildRewardMailto(details));
    gmailLink.setAttribute('href', buildRewardGmailUrl(details));
    actions.hidden = false;
  }
  function setLoading() {
    current = null;
    codeValue.textContent = t('reward.generating');
    codeBox.classList.add('is-loading');
    codeBox.classList.remove('is-error');
    copyBtn.disabled = true;
    statusLine.hidden = true;
    retryBtn.hidden = true;
    actions.hidden = true;
  }
  function setError() {
    current = null;
    codeValue.textContent = t('reward.serverDown');
    codeBox.classList.remove('is-loading');
    codeBox.classList.add('is-error');
    copyBtn.disabled = true;
    statusLine.textContent = t('reward.safe');
    statusLine.hidden = false;
    retryBtn.hidden = false;
    actions.hidden = true;
  }

  if (code) setCode(code);
  else setLoading();
  focusPrimary(continueBtn, keyboard);

  return { node, setCode, setLoading, setError };
}

export function GameCompleteModal({ heroName, gameTime, score, energy, maxEnergy, stars = null, maxStars = 24, tokens = null, onHome, onShare = null, keyboard = false }) {
  const stats = [
    ['trophy', t('complete.explorer'), heroName],
    ['clock', t('complete.time'), formatTime(gameTime)],
    ['star', t('common.score'), fmtNum(score)],
    ['heart', t('complete.energy'), `${energy}/${maxEnergy}`]
  ];
  if (stars !== null) stats.push(['star', t('complete.stars'), `${stars}/${maxStars}`]);
  if (tokens !== null) stats.push(['token', t('complete.tokens'), String(tokens)]);
  const statGrid = el('div', { class: 'ra-stat-grid' }, stats.map(([ic, label, value], i) =>
    el('div', { class: 'ra-anim-slide-up', style: `animation-delay:${0.25 + i * 0.1}s;` }, [el('strong', {}, [icon(ic), ` ${label}`]), value])
  ));

  const fx = createVictoryFX();
  const homeBtn = el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: onHome }, [icon('home'), ` ${t('complete.home')}`]);
  const panel = el('div', { class: 'ra-panel' }, [
    el('div', { class: 'ra-victory-trophy' }, [icon('trophy')]),
    el('h2', { class: 'ra-modal-title success ra-victory-title' }, [icon('crown'), ` ${t('complete.title')}`]),
    el('p', { class: 'ra-text ra-center ra-good' }, t('complete.saved')),
    statGrid,
    el('p', { class: 'ra-text ra-center ra-good' }, t('complete.master')),
    onShare ? el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: onShare }, [icon('share'), ` ${t('share.button')}`]) : null,
    homeBtn
  ]);
  focusPrimary(homeBtn, keyboard);
  return el('div', { class: 'ra-screen' }, fx ? [fx, panel] : [panel]);
}

export function GameOverModal({ level, maxLevel, score, gameTime, bestLevel, inArena = false, onRetry, onHome, keyboard = false }) {
  const retryBtn = el('button', { class: 'ra-btn ra-btn--primary', type: 'button', onclick: onRetry }, [icon(inArena ? 'blade' : 'restart'), ` ${inArena ? t('gameover.retryBoss') : t('gameover.retry')}`]);
  const panel = el('div', { class: 'ra-panel' }, [
    el('h2', { class: 'ra-modal-title danger' }, [icon('skull'), ` ${t('gameover.title')}`]),
    el('p', { class: 'ra-text ra-center ra-warn' }, t('gameover.subtitle')),
    el('div', { class: 'ra-stat-grid' }, [
      el('div', {}, [el('strong', {}, [icon('target'), ` ${t('gameover.level')}`]), `${level}/${maxLevel}`]),
      el('div', {}, [el('strong', {}, [icon('star'), ` ${t('gameover.score')}`]), fmtNum(score)]),
      el('div', {}, [el('strong', {}, [icon('clock'), ` ${t('gameover.time')}`]), formatTime(gameTime)])
    ]),
    el('p', { class: 'ra-text ra-center ra-text--small' },
      inArena ? t('gameover.arenaNote') : t('gameover.savedNote', { n: Math.min(bestLevel, maxLevel) })),
    el('div', { class: 'ra-row' }, [
      retryBtn,
      el('button', { class: 'ra-btn ra-btn--ghost', type: 'button', onclick: onHome }, [icon('home'), ` ${t('gameover.menu')}`])
    ])
  ]);
  focusPrimary(retryBtn, keyboard);
  return el('div', { class: 'ra-screen' }, panel);
}
