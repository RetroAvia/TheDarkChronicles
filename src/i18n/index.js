// Languages: Italian (the original) and English.
//
//   t('menu.play')                    → "Gioca" / "Play"
//   t('results.rank', { rank: 3 })    → "3° della settimana" / "3rd this week"
//   tn('results.missing', 2)          → picks the `_one` / `_other` form
//   pick({ it: '…', en: '…' })        → content written in both languages
//
// The language is the player's choice (settings.lang) or, until they make
// one, the browser's: Italian for Italian browsers, English for everyone
// else. Every text of the game lives in it.js / en.js — test/i18n.mjs checks
// that the two dictionaries have exactly the same keys and placeholders.

import it from './it.js';
import en from './en.js';

const DICTS = { it, en };

export const LANGS = [
  { id: 'it', label: 'Italiano', short: 'IT' },
  { id: 'en', label: 'English', short: 'EN' }
];

let current = 'it';
const listeners = new Set();

/** The language to use for a saved preference (null = follow the browser). */
export function detectLang(pref = null) {
  if (pref && DICTS[pref]) return pref;
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const list = (nav?.languages?.length ? nav.languages : [nav?.language]).filter(Boolean);
  if (!list.length) return 'it';
  for (const l of list) {
    const base = String(l).toLowerCase().split('-')[0];
    if (DICTS[base]) return base;
  }
  return 'en';
}

export function lang() {
  return current;
}

/** Locale tag for numbers and dates. */
export function locale() {
  return current === 'it' ? 'it-IT' : 'en-GB';
}

function lookup(dict, key) {
  let node = dict;
  for (const part of key.split('.')) {
    if (node == null || typeof node !== 'object') return undefined;
    node = node[part];
  }
  return node;
}

function fill(text, params) {
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (m, k) => (params[k] !== undefined && params[k] !== null ? String(params[k]) : m));
}

/** A text of the interface. Missing in the current language → Italian →
 * the key itself (visible, so a gap is noticed instead of hidden). */
export function t(key, params) {
  const v = lookup(DICTS[current], key) ?? lookup(DICTS.it, key);
  if (typeof v === 'string') return fill(v, params);
  if (Array.isArray(v)) return v.map((s) => fill(String(s), params));
  return key;
}

/** Singular/plural: `key_one` when n is 1, `key_other` otherwise. */
export function tn(key, n, params = {}) {
  return t(`${key}_${n === 1 ? 'one' : 'other'}`, { n, ...params });
}

/** Ordinal for ranks: 1° / 1st. */
export function ordinal(n) {
  if (current === 'it') return `${n}°`;
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th';
  return `${n}${s}`;
}

export function fmtNum(n) {
  return Number(n || 0).toLocaleString(locale());
}

/** Content written in both languages: { it, en } (or a plain string). */
export function pick(value) {
  if (value == null || typeof value !== 'object') return value;
  return value[current] ?? value.it;
}

/** Switches language; the page's lang attribute, title and description follow. */
export function setLang(id) {
  const next = DICTS[id] ? id : 'it';
  const changed = next !== current;
  current = next;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
    document.title = t('meta.title');
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'));
  }
  if (changed) for (const fn of listeners) { try { fn(next); } catch { /* a listener must not break the switch */ } }
  return next;
}

/** Called after every language switch; returns the unsubscribe function. */
export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** For tests: both dictionaries. */
export const _DICTS = DICTS;
