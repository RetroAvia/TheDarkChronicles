import { getDevicePixelRatio } from '../utils/device.js';
import { makeCanvas } from '../gfx/SpriteSheet.js';
import { GFX } from './quality.js';

// --- design viewport -------------------------------------------------------
// The world is authored in "world units" (see world/levels.js: platforms sit
// between y 0 and ~540). The renderer picks a scale so that AT LEAST this
// much of the world is always visible, instead of the old height-only scale
// which, on a phone held upright, left barely 260 world px of horizontal
// room — roughly one platform's worth of visibility.
const MIN_VIEW_W = 980;   // world px that must fit horizontally
const MIN_VIEW_H = 520;   // world px that must fit vertically
const MIN_SCALE = 0.3;
const MAX_SCALE = 2.4;

// Fallback used only when the player dismisses the "rotate your device"
// prompt and insists on playing upright: a narrower horizontal window than
// landscape, but still ~3x what the old scaling gave them.
const PORTRAIT_VIEW_W = 760;

/** World units per art pixel. The whole game is painted on a low-resolution
 * buffer at this ratio (about 490x260 art pixels on a 16:9 screen, the size
 * of a GBA-style screen) and then scaled up; see present(). */
export const PX = 2;

// Above this many device pixels per art pixel, plain nearest-neighbour
// scaling is already even enough (a 4-5 px pixel next to a 5 px one is
// invisible); below it, the two-step "sharp bilinear" path is used.
const SHARP_BELOW = 4;

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    /** Visible world region, in world units. Recomputed on every resize. */
    this.scale = 1;
    this.viewW = MIN_VIEW_W;
    this.viewH = MIN_VIEW_H;

    /** The low-resolution art buffer everything is painted on. */
    this.buffer = makeCanvas(1, 1);
    this.bctx = this.buffer.getContext('2d', { alpha: false });
    this.artW = 1;
    this.artH = 1;
    /** Camera position in whole art pixels for the frame being painted, and
     * the sub-pixel remainder that present() applies when scaling up. */
    this.originX = 0;
    this.originY = 0;
    this._fracX = 0;
    this._fracY = 0;
    this._sharp = null; // intermediate canvas for the sharp-bilinear path

    /** True while the device is upright AND touch-based (see Game: this is
     * what raises the rotate prompt). Recomputed on resize/orientation. */
    this.isPortrait = false;
    /** Set by Game when the player explicitly chooses to play upright. */
    this.allowPortrait = false;

    this._resize = this._resize.bind(this);
    window.addEventListener('resize', this._resize);
    window.addEventListener('orientationchange', this._resize);
    // Mobile browsers resize the visual viewport (URL bar collapsing) without
    // always firing a window resize — this keeps the canvas honest.
    window.visualViewport?.addEventListener('resize', this._resize);
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this._ro = new ResizeObserver(this._resize);
      this._ro.observe(canvas.parentElement);
    }
    this._resize();
  }

  _resize() {
    const parent = this.canvas.parentElement;
    const rect = parent.getBoundingClientRect();
    const w = parent.clientWidth || rect.width;
    const h = parent.clientHeight || rect.height;
    this.dpr = Math.min(getDevicePixelRatio(), GFX.maxDpr);
    this.width = Math.max(1, Math.round(w));
    this.height = Math.max(1, Math.round(h));
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this._recomputeView();
    // the game re-checks the rotate prompt and the controls on every change,
    // including the ones only the ResizeObserver sees (first layout, URL bar)
    this.onResize?.();
  }

  _recomputeView() {
    this.isPortrait = this.height > this.width * 1.05;

    const scale = this.isPortrait
      ? this.width / PORTRAIT_VIEW_W
      : Math.min(this.width / MIN_VIEW_W, this.height / MIN_VIEW_H);

    this.scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
    this.viewW = this.width / this.scale;
    this.viewH = this.height / this.scale;

    // One spare art pixel on each axis: the buffer is painted at a whole-
    // pixel camera position and shifted by the remainder when presented.
    const w = Math.ceil(this.viewW / PX) + 1;
    const h = Math.ceil(this.viewH / PX) + 1;
    if (w !== this.artW || h !== this.artH) {
      this.artW = w;
      this.artH = h;
      this.buffer.width = w;
      this.buffer.height = h;
      this.bctx = this.buffer.getContext('2d', { alpha: false });
    }
    if (this.bctx) this.bctx.imageSmoothingEnabled = false;
  }

  /** Re-reads the DPR cap after a quality change. */
  refreshQuality() {
    this._resize();
  }

  /**
   * Starts a frame for a camera at (camX, camY) world units. Returns the art
   * buffer's context; the caller converts world positions with toArtX/Y.
   */
  begin(camX, camY) {
    const ax = camX / PX, ay = camY / PX;
    this.originX = Math.floor(ax);
    this.originY = Math.floor(ay);
    this._fracX = ax - this.originX;
    this._fracY = ay - this.originY;
    const ctx = this.bctx;
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.imageSmoothingEnabled = false;
    }
    return ctx;
  }

  /** Is a world rectangle (plus a margin, world px) on screen this frame?
   * Long levels have hundreds of objects: only the visible ones are drawn. */
  visible(x, y, w, h, margin = 24) {
    const ax0 = (x - margin) / PX - this.originX, ax1 = (x + w + margin) / PX - this.originX;
    const ay0 = (y - margin) / PX - this.originY, ay1 = (y + h + margin) / PX - this.originY;
    return ax1 >= 0 && ax0 <= this.artW && ay1 >= 0 && ay0 <= this.artH;
  }

  /** World x → buffer x (whole art pixels). */
  toArtX(x) {
    return Math.round(x / PX) - this.originX;
  }

  toArtY(y) {
    return Math.round(y / PX) - this.originY;
  }

  /**
   * Scales the art buffer up onto the screen. The camera's sub-pixel
   * remainder and the screen shake are applied here, in screen space, so
   * scrolling stays smooth while every sprite stays locked to the art grid.
   */
  present(shakeX = 0, shakeY = 0) {
    const ctx = this.ctx;
    const s = this.scale * PX;                  // CSS px per art px
    const dx = -this._fracX * s + shakeX;
    const dy = -this._fracY * s + shakeY;
    const dw = this.artW * s, dh = this.artH * s;
    const device = s * this.dpr;

    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, this.width, this.height);

    const k = Math.ceil(device - 0.01);
    const needsSharp = GFX.tier === 'high' && device < SHARP_BELOW && Math.abs(device - Math.round(device)) > 0.02;
    if (needsSharp && k >= 2) {
      // "Sharp bilinear": integer nearest-neighbour upscale first, then a
      // small bilinear downscale to the final size. Pixels stay crisp AND
      // equally sized, and there is no column shimmer while scrolling.
      const iw = this.artW * k, ih = this.artH * k;
      if (!this._sharp) this._sharp = makeCanvas(iw, ih);
      if (this._sharp.width !== iw || this._sharp.height !== ih) {
        this._sharp.width = iw;
        this._sharp.height = ih;
      }
      const sctx = this._sharp.getContext('2d', { alpha: false });
      if (sctx) {
        sctx.imageSmoothingEnabled = false;
        sctx.drawImage(this.buffer, 0, 0, iw, ih);
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this._sharp, 0, 0, iw, ih, dx, dy, dw, dh);
        return;
      }
    }
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.buffer, 0, 0, this.artW, this.artH, dx, dy, dw, dh);
  }

  destroy() {
    window.removeEventListener('resize', this._resize);
    window.removeEventListener('orientationchange', this._resize);
    window.visualViewport?.removeEventListener('resize', this._resize);
    this._ro?.disconnect();
  }
}
