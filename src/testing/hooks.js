// Hooks for the end-to-end tests (e2e/*.spec.js). Loaded ONLY by a build
// made with `vite build --mode e2e` (see main.js): the production build does
// not contain this file at all, so nobody can use it to skip levels.
export function installTestHooks(game) {
  window.__tdc = {
    game,
    state: () => game.state,
    level: () => game.currentLevelIndex,
    /** Ends the current level as if the portal was reached. */
    finishLevel({ time = null, allCrystals = true } = {}) {
      const lvl = game.level;
      if (!lvl) return false;
      if (allCrystals) lvl.collectibles.forEach((c) => { c.collected = true; });
      if (lvl.boss) lvl.boss.defeated = true;
      if (Number.isFinite(time)) game.levelTime = time;
      game.levelComplete();
      return true;
    },
    /** Unlocks the campaign up to a level. */
    unlock(level) {
      game.save.data.bestLevel = level;
      game.save.save();
    },
    save: () => structuredClone(game.save.data)
  };
}
