// Shared steps for the end-to-end tests.
import { expect } from '@playwright/test';

export const SAVE_KEY = 'retroavia.dimensions.v4';

/** A saved game to start from (merged into an empty save). */
export function seedSave(page, data) {
  return page.addInitScript(([key, value]) => {
    if (!sessionStorage.getItem('__seeded')) {
      localStorage.setItem(key, JSON.stringify(value));
      sessionStorage.setItem('__seeded', '1');
    }
  }, [SAVE_KEY, { levelsVersion: 2, ...data }]);
}

/**
 * Simulates the server functions (/api/*). By default the leaderboard is off
 * and codes cannot be issued (like a preview without configuration); pass
 * handlers to change that for a test.
 */
export async function mockApi(page, { leaderboard = null, claim = null } = {}) {
  await page.route('**/api/leaderboard**', async (route) => {
    const req = route.request();
    if (!leaderboard) return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"disabled"}' });
    const url = new URL(req.url());
    const body = req.postDataJSON?.() || null;
    const out = await leaderboard({ method: req.method(), url, body });
    return route.fulfill({ status: out.status || 200, contentType: 'application/json', body: JSON.stringify(out.body ?? out) });
  });
  await page.route('**/api/claim**', async (route) => {
    if (!claim) return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"not-configured"}' });
    const body = route.request().postDataJSON?.() || {};
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(claim(body)) });
  });
}

/** Collects page errors and console errors (network failures excepted). */
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (/Failed to load resource|net::ERR|status of (4|5)\d\d/.test(text)) return;
    errors.push(`console: ${text}`);
  });
  return errors;
}

export async function openGame(page) {
  await page.goto('/');
  await expect(page.locator('.ra-screen--title')).toBeVisible();
  await page.waitForFunction(() => !!window.__tdc);
}

/** From the title screen to the menu. */
export async function toMenu(page) {
  await page.locator('.ra-title-start').click();
  await expect(page.locator('.ra-screen--menu')).toBeVisible();
}

export async function gameState(page) {
  return page.evaluate(() => window.__tdc.state());
}

export async function waitState(page, state) {
  await expect.poll(() => gameState(page), { timeout: 10_000 }).toBe(state);
}

/** Starts the selected dimension from the Play page (first game: new hero). */
export async function startFromMenu(page, name = 'Tester') {
  await page.locator('.ra-start-btn').click();
  const dialog = page.locator('.ra-panel--newhero');
  if (await dialog.isVisible().catch(() => false)) {
    await dialog.locator('input').fill(name);
    await dialog.locator('.ra-btn--primary').click();
  }
  await expect(page.locator('.ra-story')).toBeVisible();
  await page.locator('.ra-story-skip').click();
  await page.locator('.ra-story-actions .ra-btn').click();
  await waitState(page, 'playing');
}

export const isTouchProject = (testInfo) => /android|iphone/.test(testInfo.project.name);
