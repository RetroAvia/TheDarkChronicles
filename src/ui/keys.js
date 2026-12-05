// Readable names for keyboard keys (KeyboardEvent.code), in the player's
// language: "Space" → SPAZIO / SPACE, "ShiftLeft" → MAIUSC / SHIFT.
import { t } from '../i18n/index.js';

const SYMBOLS = {
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/'
};

export function keyLabel(code) {
  if (!code) return '—';
  if (SYMBOLS[code]) return SYMBOLS[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^Numpad\d$/.test(code)) return `NUM ${code.slice(6)}`;
  if (/^F\d{1,2}$/.test(code)) return code;
  const named = {
    Space: 'keys.space', ShiftLeft: 'keys.shift', ShiftRight: 'keys.shift', ControlLeft: 'keys.ctrl', ControlRight: 'keys.ctrl',
    Escape: 'keys.esc', Enter: 'keys.enter', Backspace: 'keys.backspace', CapsLock: 'keys.caps', Tab: 'keys.tab'
  };
  if (named[code]) return t(named[code]);
  return code.replace(/(Left|Right)$/, '').toUpperCase();
}

/** "A / ←" for the keys of an action. */
export function keysText(codes) {
  return codes.map(keyLabel).join(' / ');
}
