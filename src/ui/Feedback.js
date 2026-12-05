// "Report a problem / leave an opinion" (menu → Info): a short form that
// becomes an email to RetroAvia. Nothing is sent automatically: the player
// sees the text, then sends it, copies it or closes the window. The email
// ends with the device details (browser, screen, controls, graphics) —
// exactly what is needed to reproduce a problem on a real phone.
import { el, copyText, mount, asDialog } from './dom.js';
import { icon } from './icons.js';
import { showToast } from './Toast.js';
import { REWARD_EMAIL } from '../rewards/rewards.js';
import { APP_VERSION } from '../version.js';
import { GFX } from '../core/quality.js';
import { t, lang } from '../i18n/index.js';

const KINDS = ['problem', 'opinion', 'idea'];

/** Browser, system and screen in one line, from what the browser reports. */
export function deviceSummary() {
  if (typeof navigator === 'undefined') return '—';
  const ua = navigator.userAgent || '';
  const os = /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'other';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'other';
  const version = (ua.match(/(?:Edg|OPR|Firefox|CriOS|Chrome|Version)\/(\d+)/) || [])[1] || '?';
  const w = typeof screen !== 'undefined' ? `${screen.width}x${screen.height}` : '?';
  const v = typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}@${(window.devicePixelRatio || 1).toFixed(2)}` : '?';
  return `${browser} ${version} · ${os} · ${t('feedback.screen')} ${w} · ${t('feedback.window')} ${v}`;
}

/** The email body. */
export function feedbackText({ kind, rating, note, heroName, touch, stats = null }) {
  const lines = [t('feedback.hello'), ''];
  lines.push(`${t('feedback.kindLabel')}: ${kind ? t(`feedback.kind.${kind}`) : '—'}`);
  if (rating) lines.push(`${t('feedback.funLabel')}: ${rating}/5`);
  lines.push('', note ? note.trim() : '—', '');
  lines.push(`— ${t('feedback.deviceTitle')} —`);
  lines.push(deviceSummary());
  lines.push(`${t('feedback.controls')}: ${touch ? 'touch' : t('feedback.keyboardPad')} · ${t('feedback.graphics')}: ${GFX.tier}${GFX.reduceMotion ? ' · reduced motion' : ''} · ${lang().toUpperCase()} · v${APP_VERSION}`);
  if (stats) {
    lines.push(`${t('feedback.lastRun')}: ${stats.level ? `L${stats.level} · ` : ''}${Math.round(stats.time || 0)}s · ${t('feedback.hits')} ${stats.hits ?? 0} · ${t('feedback.falls')} ${stats.falls ?? 0} · game over ${stats.gameOvers ?? 0}`);
    if (stats.deathsAt?.length) lines.push(`${t('feedback.hardSpots')}: ${stats.deathsAt.join(', ')}`);
  }
  if (heroName) lines.push('', `${t('feedback.explorer')}: ${heroName}`);
  return lines.join('\n');
}

export function FeedbackModal({ heroName, touch = false, keyboard = false, stats = null, onDone = null }) {
  let kind = 'problem';
  let rating = null;
  const kindButtons = KINDS.map((k) => el('button', {
    class: `ra-choice ${k === kind ? 'selected' : ''}`.trim(), type: 'button', role: 'radio', 'aria-checked': k === kind ? 'true' : 'false',
    onclick: () => {
      kind = k;
      kindButtons.forEach((b, i) => { const on = KINDS[i] === k; b.classList.toggle('selected', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    }
  }, t(`feedback.kind.${k}`)));
  const rateButtons = [1, 2, 3, 4, 5].map((n) => el('button', {
    class: 'ra-choice', type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': t('feedback.rate', { n }),
    onclick: () => {
      rating = n;
      rateButtons.forEach((b, i) => { const on = i + 1 === n; b.classList.toggle('selected', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); });
    }
  }, String(n)));
  const note = el('textarea', { class: 'ra-feedback-note', id: 'ra-feedback-note', maxlength: '600', rows: '4', placeholder: t('feedback.placeholder') });

  const subject = () => `${t(`feedback.kind.${kind}`)} — The Dark Chronicles v${APP_VERSION}`;
  const body = () => feedbackText({ kind, rating, note: note.value, heroName, touch, stats });
  const sendBtn = el('button', {
    class: 'ra-btn ra-btn--primary', type: 'button',
    onclick: () => {
      window.location.href = `mailto:${REWARD_EMAIL}?subject=${encodeURIComponent(subject())}&body=${encodeURIComponent(body())}`;
      showToast(`✉️ ${t('feedback.thanks')}`);
    }
  }, [icon('mail'), ` ${t('feedback.send')}`]);
  const gmailBtn = el('a', {
    class: 'ra-btn ra-btn--ghost ra-btn--link', target: '_blank', rel: 'noopener noreferrer', href: '#',
    onclick: (e) => { e.currentTarget.href = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(REWARD_EMAIL)}&su=${encodeURIComponent(subject())}&body=${encodeURIComponent(body())}`; }
  }, 'Gmail');
  const copyBtn = el('button', {
    class: 'ra-btn ra-btn--ghost', type: 'button',
    onclick: async () => showToast((await copyText(body())) ? `📋 ${t('feedback.copied', { email: REWARD_EMAIL })}` : t('rewards.copyFailed'))
  }, [icon('copy'), ` ${t('common.copy')}`]);
  const closeBtn = el('button', { class: 'ra-btn ra-btn--ghost ra-btn--quiet', type: 'button', onclick: () => close() }, t('common.close'));

  const panel = el('div', { class: 'ra-panel ra-panel--feedback' }, [
    el('p', { class: 'ra-eyebrow' }, [icon('chat'), ` ${t('feedback.eyebrow')}`]),
    el('h2', { class: 'ra-title' }, t('feedback.title')),
    el('p', { class: 'ra-text' }, t('feedback.intro')),
    el('div', { class: 'ra-feedback-q' }, [el('p', { class: 'ra-feedback-label', id: 'ra-fb-kind' }, t('feedback.kindLabel')), el('div', { class: 'ra-choices', role: 'radiogroup', 'aria-labelledby': 'ra-fb-kind' }, kindButtons)]),
    el('div', { class: 'ra-feedback-q' }, [el('p', { class: 'ra-feedback-label', id: 'ra-fb-fun' }, t('feedback.funLabel')), el('div', { class: 'ra-choices', role: 'radiogroup', 'aria-labelledby': 'ra-fb-fun' }, rateButtons)]),
    el('label', { class: 'ra-feedback-label', for: 'ra-feedback-note' }, t('feedback.noteLabel')),
    note,
    el('p', { class: 'ra-hint-line ra-hint-left' }, t('feedback.deviceNote')),
    el('div', { class: 'ra-row ra-row--wrap' }, [sendBtn, gmailBtn, copyBtn]),
    closeBtn
  ]);
  const node = el('div', { class: 'ra-screen ra-screen--over', 'data-nav': 'spatial' }, panel);
  mount(node);
  const close = asDialog(node, { label: t('feedback.title'), onClose: onDone, keyboard, initial: kindButtons[0] });
  return node;
}
