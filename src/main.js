import './style/theme.css';
import './style/base.css';
import './style/animations.css';
import './style/ui.css';

import { Renderer } from './core/Renderer.js';
import { Game } from './core/Game.js';
import { GameLoop } from './core/GameLoop.js';
import { t } from './i18n/index.js';

function installAntiZoomGuards() {
  let lastTouchEnd = 0;
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length > 1 && !e.target?.closest?.('input, textarea, select')) {
      e.preventDefault();
    }
  }, { passive: false });
  document.addEventListener('touchend', (e) => {
    const now = performance.now();
    if (now - lastTouchEnd < 320 && !e.target?.closest?.('button, a, input, textarea, select')) {
      e.preventDefault();
    }
    lastTouchEnd = now;
  }, { passive: false });
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
}

installAntiZoomGuards();

// RetroAvia's leaderboard page lives at the game's address + "#admin" (see
// src/admin/AdminPanel.js); everyone else gets the game.
if (location.hash === '#admin') {
  import('./admin/AdminPanel.js').then((m) => m.startAdmin());
} else {
  startGame();
}

function startGame() {
  const canvas = document.getElementById('game-canvas');
  const renderer = new Renderer(canvas);
  const game = new Game(renderer);

  const loop = new GameLoop({
    update: (dt) => game.update(dt),
    render: (alpha) => game.render(alpha),
    onError: () => {
      // The loop itself survives an exception (it reschedules before
      // running), but the player still deserves to know something went wrong
      // instead of watching the game quietly misbehave.
      const note = document.createElement('div');
      note.className = 'ra-crash-note';
      note.textContent = t('crash');
      document.body.appendChild(note);
      setTimeout(() => note.remove(), 9000);
    }
  });

  loop.start();

  // Dismiss the boot splash once the first frame is actually on screen, so
  // the player never stares at a black rectangle while the module graph loads.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const splash = document.getElementById('boot-splash');
      if (!splash) return;
      splash.classList.add('is-done');
      setTimeout(() => splash.remove(), 600);
    });
  });

  if (import.meta.env.DEV) {
    window.__retroaviaGame = game;
  }
  // test hooks: only in the build made for the end-to-end tests
  if (import.meta.env.MODE === 'e2e') {
    import('./testing/hooks.js').then((m) => m.installTestHooks(game));
  }
}
