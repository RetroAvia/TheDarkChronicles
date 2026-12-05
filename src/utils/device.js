/** Best first guess at whether to show the on-screen touch controls: phones
 * and tablets (no hover, coarse pointer). Hybrids such as touchscreen laptops
 * start with the keyboard UI and switch to touch controls the moment they are
 * actually touched (see Game._syncInputMode). The old test — any touch
 * support at all — put touch buttons and a "rotate your phone" prompt on
 * plenty of Windows laptops. */
export function prefersTouchUI() {
  const mm = (q) => (typeof matchMedia === 'function' ? matchMedia(q).matches : false);
  return mm('(hover: none) and (pointer: coarse)') || (mm('(pointer: coarse)') && !mm('(hover: hover)'));
}

export function prefersReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function getDevicePixelRatio() {
  // cap DPR to keep the canvas fast on high-density mobile panels
  return Math.min(window.devicePixelRatio || 1, 2);
}
