// A real game: new hero, story, play, pause, results, share, quiz, and the
// discount code at dimension 4.
import { test, expect } from '@playwright/test';
import { mockApi, watchErrors, openGame, toMenu, seedSave, startFromMenu, waitState, isTouchProject } from './helpers.js';

test('prima partita: nome, storia, gioco, pausa, risultati, condivisione, quiz', async ({ page }, testInfo) => {
  test.slow();   // the whole first game, from the name to the quiz
  await mockApi(page);
  const errors = watchErrors(page);
  await openGame(page);
  await toMenu(page);
  await startFromMenu(page, 'Prova');
  expect(await page.evaluate(() => window.__tdc.save().heroName)).toBe('Prova');

  if (isTouchProject(testInfo)) await expect(page.locator('.ra-mobile-controls')).toBeVisible();
  // pause and resume
  await page.locator('.ra-hud-pause:not(.ra-hud-fullscreen)').click();
  await waitState(page, 'paused');
  await expect(page.getByRole('dialog', { name: /Pausa|Pause/ })).toBeVisible();
  await page.locator('.ra-screen--pause .ra-btn--primary').click();
  await waitState(page, 'playing');

  // the level is won (test hook), under the par, every crystal
  await page.evaluate(() => window.__tdc.finishLevel({ time: 40.5 }));
  await waitState(page, 'results');
  await expect(page.locator('.ra-star--new')).toHaveCount(3);

  // the shareable picture downloads as a PNG
  await page.getByRole('button', { name: /Condividi|Share/ }).click();
  await expect(page.locator('.ra-share-preview')).toHaveAttribute('src', /^(blob:|data:image\/png)/);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('.ra-panel--share a[download]').click()
  ]);
  expect(download.suggestedFilename()).toMatch(/the-dark-chronicles-alpha-story\.png/);
  await page.keyboard.press('Escape');
  await expect(page.locator('.ra-panel--share')).toHaveCount(0);

  // story, then the quiz between levels
  await page.locator('.ra-panel--results .ra-btn--primary').click();
  await waitState(page, 'story');
  await page.locator('.ra-story-skip').click();
  await page.locator('.ra-story-actions .ra-btn').click();
  await waitState(page, 'quiz');
  await page.locator('.ra-quiz-answer').first().click();
  await expect(page.locator('.ra-quiz-result')).toBeVisible();
  await page.locator('.ra-quiz-panel .ra-btn--primary').click();
  await waitState(page, 'story');
  expect(await page.evaluate(() => window.__tdc.level())).toBe(2);
  expect(errors).toEqual([]);
});

test('dimensione 4: il codice sconto arriva dal server e resta nei Premi', async ({ page }) => {
  await mockApi(page, { claim: ({ tier }) => ({ code: tier === 'midpoint' ? 'RETRO3-0ZK7Q2XM-H8TPWA' : 'RETRO5-0ZK7Q2XM-H8TPWB' }) });
  await seedSave(page, { bestLevel: 4, heroName: 'Premio', chosenClass: 'guardiano' });
  await openGame(page);
  await toMenu(page);
  await startFromMenu(page);
  expect(await page.evaluate(() => window.__tdc.level())).toBe(4);
  await page.evaluate(() => window.__tdc.finishLevel({ time: 80 }));
  await waitState(page, 'results');
  await page.locator('.ra-panel--results .ra-btn--primary').click();
  await page.locator('.ra-story-skip').click();
  await page.locator('.ra-story-actions .ra-btn').click();
  await page.locator('.ra-quiz-answer').first().click();
  await page.locator('.ra-quiz-panel .ra-btn--primary').click();
  await waitState(page, 'reward');
  await expect(page.locator('.ra-reward-code-value')).toHaveText('RETRO3-0ZK7Q2XM-H8TPWA');
  await expect(page.locator('a[href^="mailto:"]').first()).toHaveAttribute('href', /RETRO3-0ZK7Q2XM-H8TPWA/);
  // back to the menu: the Rewards page lists it
  await page.evaluate(() => window.__tdc.game.showMainMenu('rewards'));
  await expect(page.locator('.ra-code-value').first()).toHaveText('RETRO3-0ZK7Q2XM-H8TPWA');
});

test('game over e "riprova" dal checkpoint', async ({ page }) => {
  await mockApi(page);
  await seedSave(page, { bestLevel: 2, heroName: 'Caduta' });
  await openGame(page);
  await toMenu(page);
  await startFromMenu(page);
  await page.evaluate(() => window.__tdc.game.triggerGameOver());
  await waitState(page, 'gameover');
  await page.locator('.ra-panel .ra-btn--primary').click();
  await waitState(page, 'playing');
});

test('gli aiuti rallentano il gioco e tengono il tempo fuori dalla classifica', async ({ page }) => {
  let scores = 0;
  await mockApi(page, {
    leaderboard: ({ method, url, body }) => {
      if (method === 'GET' && url.searchParams.get('status')) return { enabled: true };
      if (body?.action === 'player') return { player: 'abcdefghjkmnpq.AAAAAAAAAAAAAAAA' };
      if (body?.action === 'run') return { run: 'x' };
      if (body?.action === 'score') { scores++; return { rank: 1, total: 1, improved: true }; }
      return { week: '2026-W39', weekStart: '2026-09-21', entries: [], me: null };
    }
  });
  await seedSave(page, { bestLevel: 2, heroName: 'Lento', leaderboard: { player: null, optIn: true }, settings: { gameSpeed: 0.7 } });
  await openGame(page);
  await toMenu(page);
  await startFromMenu(page);
  await page.evaluate(() => window.__tdc.finishLevel({ time: 70 }));
  await waitState(page, 'results');
  await expect(page.locator('.ra-rank')).toContainText(/aiuti|assists/i);
  expect(scores).toBe(0);
});
