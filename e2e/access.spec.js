// Accessibility: every screen passes the audit (e2e/a11y.js) in both
// languages, the whole game can be driven from the keyboard, and the
// accessibility settings really change the page.
import { test, expect } from '@playwright/test';
import { mockApi, openGame, toMenu, seedSave, startFromMenu, waitState, isTouchProject } from './helpers.js';
import { audit } from './a11y.js';

for (const locale of ['it-IT', 'en-US']) {
  test(`ogni schermata supera il controllo di accessibilità (${locale})`, async ({ browser }, testInfo) => {
    test.slow();   // a tour of every screen, with an audit on each
    const phone = isTouchProject(testInfo);
    const ctx = await browser.newContext({ ...testInfo.project.use, locale });
    const page = await ctx.newPage();
    await mockApi(page);
    await seedSave(page, { bestLevel: 5, heroName: 'Audit', rewardCodes: { midpoint: 'RETRO3-0ZK7Q2XM-H8TPWA' }, unlockedRewards: ['RETRO3-0ZK7Q2XM-H8TPWA'] });
    await openGame(page);
    const problems = {};
    const run = async (name) => { const p = await audit(page, { phone }); if (p.length) problems[name] = p; };
    await run('titolo');
    await toMenu(page);
    for (const id of ['play', 'hero', 'board', 'rewards', 'settings', 'info']) {
      await page.locator(`#ra-tab-${id}`).click();
      await page.waitForTimeout(150);
      await run(`menu:${id}`);
    }
    await page.locator('#ra-tab-play').click();
    await startFromMenu(page);
    await page.locator('.ra-hud-pause:not(.ra-hud-fullscreen)').click();
    await waitState(page, 'paused');
    await run('pausa');
    await page.locator('.ra-screen--pause .ra-btn').nth(1).click();
    await run('impostazioni in gioco');
    await page.keyboard.press('Escape');
    await page.locator('.ra-screen--pause .ra-btn--primary').click();
    await page.evaluate(() => window.__tdc.finishLevel({ time: 60 }));
    await waitState(page, 'results');
    await page.waitForTimeout(1500);
    await run('risultati');
    expect(problems).toEqual({});
    await ctx.close();
  });
}

test('tutto il percorso si fa con la tastiera', async ({ page }, testInfo) => {
  test.skip(isTouchProject(testInfo), 'tastiera fisica');
  await mockApi(page);
  await openGame(page);
  await page.keyboard.press('Enter');
  await expect(page.locator('.ra-screen--menu')).toBeVisible();
  // the Play button has the focus: Enter starts, the new-hero dialog opens with the name field focused
  await expect(page.locator('.ra-start-btn')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.ra-panel--newhero input')).toBeFocused();
  await page.keyboard.type('Tastiera');
  // TAB stays inside the dialog
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab');
  expect(await page.evaluate(() => !!document.activeElement.closest('.ra-panel--newhero'))).toBe(true);
  await page.locator('.ra-panel--newhero input').focus();
  await page.keyboard.press('Enter');
  await waitState(page, 'story');
  // ENTER shows the whole text, ENTER again continues
  for (let i = 0; i < 4 && (await page.evaluate(() => window.__tdc.state())) === 'story'; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
  }
  await waitState(page, 'playing');
  // the hero moves with the arrows
  const x0 = await page.evaluate(() => window.__tdc.game.player.x);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(400);
  await page.keyboard.up('ArrowRight');
  expect(await page.evaluate(() => window.__tdc.game.player.x)).toBeGreaterThan(x0 + 20);
  // ESC pauses, ESC resumes
  await page.keyboard.press('Escape');
  await waitState(page, 'paused');
  await expect(page.locator('.ra-screen--pause .ra-btn--primary')).toBeFocused();
  await page.keyboard.press('Escape');
  await waitState(page, 'playing');
});

test('movimento ridotto e testo grande cambiano davvero la pagina', async ({ page }) => {
  await mockApi(page);
  await seedSave(page, { settings: { motion: 'reduced', textSize: 'large', flashes: 'reduced' } });
  await openGame(page);
  await expect(page.locator('html')).toHaveClass(/ra-reduce-motion/);
  await expect(page.locator('html')).toHaveClass(/ra-text-large/);
  const anim = await page.locator('.ra-title-start').evaluate((n) => getComputedStyle(n).animationIterationCount);
  expect(anim).toBe('1');
  expect(await page.evaluate(() => window.__tdc.game.menuKey)).toBe('alpha'); // the title does not cycle
});

test('il sistema operativo con "riduci movimento" viene rispettato', async ({ browser }, testInfo) => {
  const ctx = await browser.newContext({ ...testInfo.project.use, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await mockApi(page);
  await openGame(page);
  await expect(page.locator('html')).toHaveClass(/ra-reduce-motion/);
  await ctx.close();
});
