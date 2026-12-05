// Phones: touch controls, the rotate prompt, the settings for the buttons.
import { test, expect } from '@playwright/test';
import { mockApi, openGame, toMenu, seedSave, startFromMenu, isTouchProject } from './helpers.js';

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(!isTouchProject(testInfo), 'solo telefoni');
  await mockApi(page);
});

test('comandi touch: si vedono, rispondono, si adattano alle impostazioni', async ({ page }) => {
  await seedSave(page, { bestLevel: 4, heroName: 'Pollice', settings: { touchSize: 'l', touchSwap: true, touchOpacity: 0.6 } });
  await openGame(page);
  await expect(page.locator('.ra-title-start')).toContainText(/Tocca|Tap/);
  await toMenu(page);
  await startFromMenu(page);
  const pad = page.locator('.ra-mobile-controls');
  await expect(pad).toBeVisible();
  await expect(pad).toHaveClass(/ra-mobile-controls--l/);
  await expect(pad).toHaveClass(/ra-mobile-controls--swap/);
  await expect(page.locator('.ra-touch-btn--down')).toBeVisible(); // ground pound from dimension 4
  const right = page.locator('.ra-touch-btn[aria-label="Destra"], .ra-touch-btn[aria-label="Right"]');
  const x0 = await page.evaluate(() => window.__tdc.game.player.x);
  const box = await right.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await right.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch' });
  await page.waitForTimeout(350);
  await right.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch' });
  expect(await page.evaluate(() => window.__tdc.game.player.x)).toBeGreaterThan(x0 + 10);
});

test('in verticale chiede di ruotare, e si può rifiutare', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await openGame(page);
  await expect(page.locator('.ra-rotate')).toBeVisible();
  await page.locator('.ra-rotate-dismiss').click();
  await expect(page.locator('.ra-rotate')).toHaveCount(0);
  await toMenu(page);
  await expect(page.locator('.ra-nav')).toBeVisible();
});
