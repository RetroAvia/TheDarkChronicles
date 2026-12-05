// Title screen, language, menu pages and settings that stay saved.
import { test, expect } from '@playwright/test';
import { mockApi, watchErrors, openGame, toMenu, seedSave, isTouchProject } from './helpers.js';

test.beforeEach(async ({ page }) => { await mockApi(page); });

test('il titolo si apre senza errori e porta al menu', async ({ page }) => {
  const errors = watchErrors(page);
  await openGame(page);
  await expect(page.locator('.ra-title-logo')).toContainText('CHRONICLES');
  await toMenu(page);
  await expect(page.locator('.ra-worldmap canvas')).toBeVisible();
  await expect(page.locator('.ra-start-btn')).toBeEnabled();
  expect(errors).toEqual([]);
});

test('la lingua segue il browser e si cambia dal titolo', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'en-US' });
  const page = await ctx.newPage();
  await mockApi(page);
  await openGame(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  const tagline = page.locator('.ra-screen--title:not([aria-hidden]) .ra-title-tagline');
  await expect(tagline).toContainText('Eight dimensions');
  await page.locator('.ra-lang-btn[lang="it"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await expect(tagline).toContainText('8 dimensioni');
  await ctx.close();
});

test('le pagine del menu si aprono con clic, Q/E ed ESC riporta al titolo', async ({ page }, testInfo) => {
  await openGame(page);
  await toMenu(page);
  for (const id of ['hero', 'board', 'rewards', 'settings', 'info', 'play']) {
    await page.locator(`#ra-tab-${id}`).click();
    await expect(page.locator(`#ra-tab-${id}`)).toHaveAttribute('aria-current', 'page');
  }
  if (!isTouchProject(testInfo)) {
    // after mouse clicks the page shortcuts must still work, even with the
    // focus nowhere (Safari does not focus a clicked button: same here)
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('KeyE');
    await expect(page.locator('#ra-tab-hero')).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('KeyQ');
    await expect(page.locator('#ra-tab-play')).toHaveAttribute('aria-current', 'page');
    await page.keyboard.press('Escape');
    await expect(page.locator('.ra-screen--title')).toBeVisible();
  }
});

test('la mappa sceglie la dimensione (mouse e frecce)', async ({ page }, testInfo) => {
  await seedSave(page, { bestLevel: 4, heroName: 'Mappa' });
  await openGame(page);
  await toMenu(page);
  await expect(page.locator('.ra-card-title')).toContainText('Delta');
  await page.locator('.ra-worldmap-node').nth(1).click();
  await expect(page.locator('.ra-card-title')).toContainText('Beta');
  await expect(page.locator('.ra-badge--boss')).toBeVisible();
  if (!isTouchProject(testInfo)) {
    await page.locator('.ra-worldmap-node').nth(1).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.ra-card-title')).toContainText('Gamma');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight'); // 5 is locked: stays on 4
    await expect(page.locator('.ra-card-title')).toContainText('Delta');
  }
  // a locked dimension cannot be picked
  await page.locator('.ra-worldmap-node').nth(6).click({ force: true });
  await expect(page.locator('.ra-card-title')).not.toContainText('Eta');
});

test('le impostazioni restano dopo aver ricaricato la pagina', async ({ page }) => {
  await openGame(page);
  await toMenu(page);
  await page.locator('#ra-tab-settings').click();
  await page.locator('[data-focus-id="lang:en"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('radiogroup', { name: 'Text', exact: true }).getByRole('radio', { name: 'Large' }).click();
  const contrast = page.locator('label.ra-setting--switch', { hasText: 'High contrast' });
  await contrast.scrollIntoViewIfNeeded();
  await contrast.click();
  await expect(page.getByRole('switch', { name: /High contrast/ })).toBeChecked();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveClass(/ra-text-large/);
  await expect(page.locator('html')).toHaveClass(/ra-contrast/);
  const save = await page.evaluate(() => window.__tdc.save().settings);
  expect(save.lang).toBe('en');
});

test('i tasti si cambiano e il gioco li usa', async ({ page }, testInfo) => {
  test.skip(isTouchProject(testInfo), 'tastiera fisica');
  await openGame(page);
  await toMenu(page);
  await page.locator('#ra-tab-settings').click();
  const jump1 = page.locator('[data-focus-id="key:jump:0"]');
  await jump1.click();
  await expect(jump1).toHaveClass(/listening/);
  await page.keyboard.press('KeyZ');
  await expect(page.locator('[data-focus-id="key:jump:0"]')).toHaveText('Z');
  const keys = await page.evaluate(() => window.__tdc.game.input.keysFor('jump'));
  expect(keys[0]).toBe('KeyZ');
  // ESC cancels, and ESC can never be taken
  await page.locator('[data-focus-id="key:dash:0"]').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-focus-id="key:dash:0"]')).not.toHaveClass(/listening/);
  await expect(page.locator('.ra-screen--menu')).toBeVisible();
});
