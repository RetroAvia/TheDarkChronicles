// Settings: language, audio, picture and motion, controls (keys can be
// changed, touch buttons resized), accessibility aids and saved data.
// Every change is applied and saved at once. The same panel is a page of
// the main menu and a window over the pause menu.
import { el } from '../dom.js';
import { icon } from '../icons.js';
import { keyLabel } from '../keys.js';
import { ConfirmModal } from '../Modals.js';
import { showToast } from '../Toast.js';
import { ACTIONS, DEFAULT_KEYS, RESERVED_KEYS } from '../../core/InputManager.js';
import { t, LANGS, detectLang } from '../../i18n/index.js';

let uid = 0;

/** Mutually exclusive choices, announced as a radio group. */
function Choice(label, options, value, onPick, { id = null, hideLabel = false } = {}) {
  const gid = `ra-set-${++uid}`;
  const buttons = options.map(([v, text]) => el('button', {
    class: `ra-seg-btn ${v === value ? 'selected' : ''}`.trim(),
    type: 'button',
    role: 'radio',
    'aria-checked': v === value ? 'true' : 'false',
    'data-focus-id': id ? `${id}:${v}` : null,
    onclick: () => {
      buttons.forEach((b, i) => {
        const on = options[i][0] === v;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-checked', on ? 'true' : 'false');
      });
      onPick(v);
    }
  }, text));
  return el('div', { class: 'ra-setting' }, [
    el('span', { class: `ra-setting-label${hideLabel ? ' ra-sr-only' : ''}`, id: gid }, label),
    el('div', { class: 'ra-seg', role: 'radiogroup', 'aria-labelledby': gid }, buttons)
  ]);
}

function Slider(label, value, onInput, { min = 0, max = 100, step = 5 } = {}) {
  const pct = (v) => `${Math.round(v * 100)}%`;
  const out = el('span', { class: 'ra-setting-value', 'aria-hidden': 'true' }, pct(value));
  const input = el('input', {
    class: 'ra-slider', type: 'range', min: String(min), max: String(max), step: String(step),
    value: String(Math.round(value * 100)), 'aria-label': label, 'aria-valuetext': pct(value)
  });
  input.addEventListener('input', () => {
    const v = Number(input.value) / 100;
    out.textContent = pct(v);
    input.setAttribute('aria-valuetext', pct(v));
    onInput(v);
  });
  return el('label', { class: 'ra-setting' }, [
    el('span', { class: 'ra-setting-label' }, [el('span', {}, label), out]),
    input
  ]);
}

function Toggle(label, value, onChange, hint = '') {
  const input = el('input', { type: 'checkbox', class: 'ra-switch-input', role: 'switch' });
  input.checked = !!value;
  input.addEventListener('change', () => onChange(input.checked));
  return el('label', { class: 'ra-setting ra-setting--switch' }, [
    el('span', { class: 'ra-setting-label' }, [el('span', {}, label), hint ? el('small', { class: 'ra-setting-hint' }, hint) : null]),
    input,
    el('span', { class: 'ra-switch', 'aria-hidden': 'true' })
  ]);
}

function Section(id, iconName, title, children) {
  return el('section', { class: 'ra-set-section', 'aria-labelledby': `ra-set-h-${id}` }, [
    el('h2', { class: 'ra-section-title', id: `ra-set-h-${id}` }, [icon(iconName), ` ${title}`]),
    ...children
  ]);
}

/** The keyboard table: two keys per action, click one and press a key. */
function KeyTable(app) {
  let keys = structuredClone(app.keys());
  const table = el('div', { class: 'ra-keys', role: 'table', 'aria-label': t('settings.keysTable') });
  let stopCapture = null;

  function save() {
    app.setSetting('keys', keys);
    keys = structuredClone(app.keys());
    render();
  }

  function capture(action, slot, btn) {
    stopCapture?.();
    btn.classList.add('listening');
    btn.textContent = t('settings.pressKey');
    app.setCapturing(true);
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') { done(); render(); return; }
      if (e.code === 'Backspace' || e.code === 'Delete') {
        keys[action].splice(slot, 1);
        done(); save(); return;
      }
      if (RESERVED_KEYS.has(e.code) || !e.code) { showToast(t('settings.keyReserved')); return; }
      // a key belongs to one action: take it away from the other one
      for (const a of ACTIONS) keys[a] = (keys[a] || []).filter((c) => c !== e.code);
      const list = keys[action] || (keys[action] = []);
      if (slot < list.length) list[slot] = e.code; else list.push(e.code);
      keys[action] = list.slice(0, 2);
      done(); save();
      document.querySelector(`[data-focus-id="key:${action}:${slot}"]`)?.focus();
    };
    const onBlur = () => { done(); render(); };
    function done() {
      window.removeEventListener('keydown', onKey, true);
      btn.removeEventListener('blur', onBlur);
      stopCapture = null;
      app.setCapturing(false);
    }
    window.addEventListener('keydown', onKey, true);
    btn.addEventListener('blur', onBlur);
    stopCapture = () => { done(); };
  }

  function render() {
    table.textContent = '';
    for (const action of ACTIONS) {
      const list = keys[action] || [];
      const cells = [0, 1].map((slot) => {
        const code = list[slot];
        const b = el('button', {
          class: `ra-key-btn ${code ? '' : 'empty'}`.trim(),
          type: 'button',
          'data-focus-id': `key:${action}:${slot}`,
          'aria-label': t('settings.keyButton', { action: t(`actions.${action}`), n: slot + 1, key: code ? keyLabel(code) : t('settings.none') }),
          onclick: () => capture(action, slot, b)
        }, code ? keyLabel(code) : '+');
        return el('span', { role: 'cell' }, b);
      });
      table.append(el('div', { class: 'ra-keys-row', role: 'row' }, [
        el('span', { class: 'ra-keys-action', role: 'rowheader' }, t(`actions.${action}`)),
        ...cells
      ]));
    }
  }
  render();
  return el('div', {}, [
    table,
    el('p', { class: 'ra-hint-line ra-hint-left' }, t('settings.keysHint')),
    el('button', { class: 'ra-btn ra-btn--ghost ra-btn--small', type: 'button', onclick: () => { keys = structuredClone(DEFAULT_KEYS); save(); showToast(t('settings.keysReset')); } }, [icon('restart'), ` ${t('settings.keysDefault')}`])
  ]);
}

/**
 * @param {object} app   see Game._menuApp: settings(), setSetting(), keys(), reset(), …
 * @param {object} o     rerender(): rebuild the page (after a language switch)
 */
export function SettingsPanel(app, { rerender = null, inGame = false } = {}) {
  const s = app.settings();
  const set = (key, value) => app.setSetting(key, value);

  const langNow = detectLang(null);
  const langOptions = [['auto', t('settings.langAuto', { lang: LANGS.find((l) => l.id === langNow)?.label || '' })], ...LANGS.map((l) => [l.id, l.label])];
  const lang = Choice(t('settings.language'), langOptions, s.lang || 'auto', (v) => {
    set('lang', v === 'auto' ? null : v);
    rerender?.();
    requestAnimationFrame(() => document.querySelector(`[data-focus-id="lang:${v}"]`)?.focus());
  }, { id: 'lang', hideLabel: true });

  const assistsOn = () => (app.settings().gameSpeed ?? 1) < 1 || (app.settings().extraEnergy ?? 0) > 0;
  const assistNote = el('p', { class: 'ra-hint-line ra-hint-left ra-assist-note', role: 'status' }, '');
  const syncAssist = () => { assistNote.textContent = assistsOn() ? t('settings.assistOn') : t('settings.assistOff'); };
  syncAssist();

  const sections = [
    Section('lang', 'globe', t('settings.language'), [lang]),
    Section('audio', 'soundOn', t('settings.audio'), [
      Toggle(t('settings.sound'), s.audio !== false, (v) => set('audio', v)),
      Slider(t('settings.music'), s.musicVolume ?? 1, (v) => set('musicVolume', v)),
      Slider(t('settings.sfx'), s.sfxVolume ?? 1, (v) => set('sfxVolume', v))
    ]),
    Section('video', 'eye', t('settings.video'), [
      Choice(t('settings.quality'), [['auto', t('settings.auto')], ['high', t('settings.high')], ['low', t('settings.low')]], s.quality || 'auto', (v) => set('quality', v)),
      el('p', { class: 'ra-hint-line ra-hint-left' }, t('settings.qualityHint')),
      Choice(t('settings.shake'), [[1, t('settings.full')], [0.5, t('settings.reduced')], [0, t('settings.off')]], s.screenShake ?? 1, (v) => set('screenShake', v)),
      Choice(t('settings.flashes'), [['normal', t('settings.normal')], ['reduced', t('settings.reduced')]], s.flashes || 'normal', (v) => set('flashes', v)),
      Choice(t('settings.motion'), [['auto', t('settings.motionAuto')], ['reduced', t('settings.reduced')], ['full', t('settings.full')]], s.motion || 'auto', (v) => set('motion', v))
    ]),
    Section('controls', 'keyboard', t('settings.controls'), [
      el('h3', { class: 'ra-sub-title' }, t('settings.keyboard')),
      KeyTable(app),
      el('h3', { class: 'ra-sub-title' }, t('settings.touch')),
      Choice(t('settings.touchSize'), [['s', t('settings.small')], ['m', t('settings.medium')], ['l', t('settings.large')]], s.touchSize || 'm', (v) => set('touchSize', v)),
      Slider(t('settings.touchOpacity'), s.touchOpacity ?? 0.85, (v) => set('touchOpacity', Math.max(0.3, v)), { min: 30, max: 100 }),
      Toggle(t('settings.touchSwap'), !!s.touchSwap, (v) => set('touchSwap', v), t('settings.touchSwapHint')),
      el('h3', { class: 'ra-sub-title' }, t('settings.gamepad')),
      el('p', { class: 'ra-text ra-text--small' }, t('settings.gamepadText'))
    ]),
    Section('access', 'access', t('settings.access'), [
      Choice(t('settings.speed'), [[1, '100%'], [0.85, '85%'], [0.7, '70%']], s.gameSpeed ?? 1, (v) => { set('gameSpeed', v); syncAssist(); }),
      Choice(t('settings.extraEnergy'), [[0, t('settings.off')], [1, '+1'], [2, '+2']], s.extraEnergy ?? 0, (v) => { set('extraEnergy', v); syncAssist(); }),
      assistNote,
      Choice(t('settings.textSize'), [['normal', t('settings.normal')], ['large', t('settings.large')]], s.textSize || 'normal', (v) => set('textSize', v)),
      Toggle(t('settings.contrast'), !!s.contrast, (v) => set('contrast', v), t('settings.contrastHint')),
      Toggle(t('settings.portrait'), !!s.allowPortrait, (v) => set('allowPortrait', v), t('settings.portraitHint'))
    ])
  ];
  if (!inGame) {
    sections.push(Section('data', 'save', t('settings.data'), [
      el('p', { class: 'ra-text ra-text--small' }, t('settings.dataText')),
      el('button', {
        class: 'ra-btn ra-btn--danger', type: 'button',
        onclick: () => ConfirmModal({
          title: t('settings.resetTitle'),
          text: t('settings.resetText'),
          confirmLabel: t('settings.resetConfirm'),
          cancelLabel: t('common.cancel'),
          onConfirm: () => { app.reset(); showToast(t('settings.resetDone')); rerender?.(); },
          keyboard: app.keyboard()
        })
      }, [icon('restart'), ` ${t('settings.reset')}`])
    ]));
  }

  const node = el('div', { class: 'ra-page ra-page--settings' }, [
    el('h1', { class: 'ra-page-title' }, [icon('settings'), ` ${t('menu.settings')}`]),
    ...sections
  ]);
  return { node, focusTarget: () => node.querySelector('.ra-seg-btn.selected') };
}
