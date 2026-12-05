// Fixed-timestep game loop.
//
// The simulation always advances in identical STEP-sized slices, however
// fast or slow the display refreshes, so a jump is exactly as high at 30 fps
// as it is at 144 fps (with a variable dt it used to be ~8% lower at 30 fps).
// render() receives `alpha` — how far we are between the last two steps — so
// Game can interpolate positions and motion stays smooth on any refresh rate.

export const STEP = 1 / 120;
const MAX_FRAME = 0.1; // a longer frame (tab switch, breakpoint) is clamped
const MAX_STEPS = Math.ceil(MAX_FRAME / STEP) + 1;

export class GameLoop {
  constructor({ update, render, onError }) {
    this.update = update;
    this.render = render;
    this.onError = onError || null;
    this._running = false;
    this._raf = null;
    this._last = 0;
    this._acc = 0;
    this._errorCount = 0;

    this._tick = this._tick.bind(this);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this._last = 0; // no giant catch-up burst on return
    });
  }

  start() {
    if (this._running) return;
    this._running = true;
    this._last = 0;
    this._acc = 0;
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this._running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
  }

  _tick(now) {
    if (!this._running) return;

    // Reschedule FIRST, so an exception below can never freeze the game.
    this._raf = requestAnimationFrame(this._tick);

    if (!this._last) this._last = now;
    const frame = Math.min(Math.max((now - this._last) / 1000, 0), MAX_FRAME);
    this._last = now;
    this._acc += frame;

    try {
      let steps = 0;
      while (this._acc >= STEP && steps < MAX_STEPS) {
        this.update(STEP);
        this._acc -= STEP;
        steps++;
      }
      if (steps >= MAX_STEPS) this._acc = 0; // never try to "catch up" forever
      this.render(this._acc / STEP);
    } catch (err) {
      this._errorCount += 1;
      // Log once with detail, then stay quiet: a bug that fires every frame
      // must not also drown the console (or the battery) in noise.
      if (this._errorCount === 1) {
        console.error('[RetroAvia] errore nel game loop:', err);
        this.onError?.(err);
      }
      if (this._errorCount > 600) this.stop(); // ~10 s of solid failure: give up cleanly
    }
  }
}
