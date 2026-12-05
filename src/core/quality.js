// Centralised graphics-quality switch.
//
// The game is pixel art painted on a small buffer (see core/Renderer.js), so
// even the high tier is light; the low tier trims what still costs on a
// weak phone:
//   glow       additive light sprites (crystals, portal, lasers, boss aura)
//   particles  size of every particle burst and of the near-layer weather
//   maxDpr     screen resolution cap
//   tier       'high' also enables the "sharp bilinear" upscale on
//              low-density screens (Renderer.present)
//
// 'auto' picks a tier once at boot from what the device actually reports;
// the player can always override it from the settings, and the choice is
// persisted (SaveManager settings.quality).

import { prefersReducedMotion } from '../utils/device.js';

export const GFX = {
  /** Additive light sprites (pre-drawn glows). */
  glow: true,
  /** Multiplier applied to every particle burst size (0.4 on low). */
  particles: 1,
  /** Cap for devicePixelRatio — fewer physical pixels to shade. */
  maxDpr: 2,
  /** Mirrors the OS "reduce motion" setting; also kills decorative CSS animation. */
  reduceMotion: false,
  /** Resolved tier: 'high' | 'low'. */
  tier: 'high',
  /** Screen-shake multiplier: the player's setting (0..1), forced to 0 when
   * the OS asks for reduced motion. */
  shake: 1,
  /** The player's own setting, remembered so reduced motion can override it. */
  shakeSetting: 1,
  /** No full-screen flashes (boss arena flicker, warp flash, lightning). */
  reduceFlashes: false,
  /** 'auto' follows the operating system; 'reduced' / 'full' override it. */
  motionSetting: 'auto'
};

/** Best-effort guess at whether this device can afford the high tier.
 * Deliberately conservative: a false "low" costs a little prettiness, a
 * false "high" costs playability. */
export function detectTier() {
  if (typeof navigator === 'undefined') return 'high';
  const mem = navigator.deviceMemory;            // Chrome/Android only
  const cores = navigator.hardwareConcurrency;   // most modern browsers
  const dpr = window.devicePixelRatio || 1;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;

  if (typeof mem === 'number' && mem <= 4) return 'low';
  if (typeof cores === 'number' && cores <= 4 && coarse) return 'low';
  // A phone pushing a 3x panel has ~2.25x the fragments of a 2x one.
  if (coarse && dpr >= 3) return 'low';
  return 'high';
}

/** @param {'auto'|'high'|'low'} setting */
export function applyQuality(setting) {
  const tier = setting === 'auto' ? detectTier() : setting;
  GFX.tier = tier;
  GFX.glow = tier === 'high';
  GFX.particles = tier === 'high' ? 1 : 0.45;
  GFX.maxDpr = tier === 'high' ? 2 : 1.5;
  return tier;
}

/** @param {number} value 0..1 from settings */
export function applyShake(value) {
  GFX.shakeSetting = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 1;
  GFX.shake = GFX.reduceMotion ? 0 : GFX.shakeSetting;
  return GFX.shake;
}

/** @param {'auto'|'reduced'|'full'} [setting] */
export function applyReducedMotion(setting = GFX.motionSetting) {
  GFX.motionSetting = setting === 'reduced' || setting === 'full' ? setting : 'auto';
  const os = typeof window !== 'undefined' && typeof matchMedia === 'function' && prefersReducedMotion();
  GFX.reduceMotion = GFX.motionSetting === 'reduced' || (GFX.motionSetting === 'auto' && os);
  GFX.shake = GFX.reduceMotion ? 0 : GFX.shakeSetting;
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('ra-reduce-motion', GFX.reduceMotion);
  }
  return GFX.reduceMotion;
}

/** @param {'normal'|'reduced'} setting */
export function applyFlashes(setting) {
  GFX.reduceFlashes = setting === 'reduced';
  return GFX.reduceFlashes;
}
