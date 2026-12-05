// The weekly leaderboard as the player sees it, against a simulated server:
// sending a time, the page with the crown and the hall of fame, and the
// "Campione" skin a week in first place unlocks. Glory only: no draws.
import { test, expect } from '@playwright/test';
import { mockApi, openGame, toMenu, seedSave, startFromMenu, waitState, isTouchProject } from './helpers.js';
import { audit } from './a11y.js';

const PLAYER = 'abcdefghjkmnpq.AAAAAAAAAAAAAAAA';

const HALL = {
  weeks: [
    { week: '2026-W38', weekStart: '2026-09-14', champions: [{ level: 1, name: 'Lampo', time: 30100, me: false }, { level: 2, name: 'Cometa', time: 52000, me: false }] },
    { week: '2026-W37', weekStart: '2026-09-07', champions: [{ level: 1, name: 'Gabri', time: 33000, me: true }] }
  ],
  mine: [{ week: '2026-W37', level: 1 }]
};

function board({ hall = HALL } = {}) {
  const sent = [];
  return {
    sent,
    handler: ({ method, url, body }) => {
      if (method === 'GET' && url.searchParams.get('status')) return { enabled: true };
      if (method === 'GET' && url.searchParams.get('hall')) return hall;
      if (body?.action === 'player') return { player: PLAYER };
      if (body?.action === 'run') return { run: `1.${Date.now().toString(36)}.abcdefghjk.AAAAAAAAAAAAAAAA` };
      if (body?.action === 'score') { sent.push(body); return { rank: 2, total: 7, improved: true }; }
      return {
        week: '2026-W39', weekStart: '2026-09-21',
        entries: [{ name: 'Lampo', time: 31200, me: false }, { name: 'Gabri', time: 35400, me: true }],
        me: { rank: 2, time: 35400 }
      };
    }
  };
}

test('dopo il livello: consenso, invio del tempo, posizione della settimana', async ({ page }) => {
  const b = board();
  await mockApi(page, { leaderboard: b.handler });
  await seedSave(page, { bestLevel: 1, heroName: 'Gabri' });
  await openGame(page);
  await toMenu(page);
  await startFromMenu(page);
  await page.evaluate(() => window.__tdc.finishLevel({ time: 35.4 }));
  await waitState(page, 'results');
  await page.getByRole('button', { name: /Sì, partecipo|Yes, I'm in/ }).click();
  await expect(page.locator('.ra-rank')).toContainText(/2°|2nd/);
  expect(b.sent).toHaveLength(1);
  expect(b.sent[0].name).toBe('Gabri');
});

test('la pagina Classifica: tempi, corona al primo, albo d\'oro, codice giocatore', async ({ page }, testInfo) => {
  const b = board();
  await mockApi(page, { leaderboard: b.handler });
  await seedSave(page, { bestLevel: 3, heroName: 'Gabri', leaderboard: { player: PLAYER, optIn: true } });
  await openGame(page);
  await toMenu(page);
  await page.locator('#ra-tab-board').click();
  const live = page.locator('.ra-board:not(.ra-hall) .ra-board-row');
  await expect(live).toHaveCount(2);
  await expect(live.first()).toHaveClass(/lead/);
  await expect(live.first().locator('.ra-icon')).toBeVisible();
  await expect(page.locator('.ra-board-row.me').first()).toContainText('Gabri');
  // hall of fame of dimension 1: two weeks, the player's own week marked
  const hall = page.locator('.ra-hall .ra-hall-row');
  await expect(hall).toHaveCount(2);
  await expect(hall.first()).toContainText('Lampo');
  await expect(hall.nth(1)).toHaveClass(/me/);
  // dimension 2: its own champion
  await page.locator('.ra-board-tab').nth(1).click();
  await expect(hall).toHaveCount(1);
  await expect(hall.first()).toContainText('Cometa');
  await expect(page.locator('.ra-player-code strong')).toHaveText('ABCD-EFGH');
  await expect(page.locator('.ra-champion')).not.toContainText(/estra(e|zion)|giveaway/i);
  expect(await audit(page, { phone: isTouchProject(testInfo) })).toEqual([]);
});

test('una settimana al primo posto sblocca la skin Campione', async ({ page }) => {
  const b = board();
  await mockApi(page, { leaderboard: b.handler });
  await seedSave(page, { bestLevel: 3, heroName: 'Gabri', leaderboard: { player: PLAYER, optIn: true } });
  await openGame(page);
  await expect(page.locator('.ra-toast')).toContainText(/campione|champion/i);
  expect(await page.evaluate(() => window.__tdc.save().leaderboard.champion)).toEqual(['2026-W37:1']);
  await toMenu(page);
  await page.locator('#ra-tab-hero').click();
  await page.getByRole('button', { name: /Sblocca: Campione|Unlock: Champion/ }).click();
  expect(await page.evaluate(() => window.__tdc.save().skins.equipped)).toBe('campione');
});

test('chi non è mai stato campione non vede la skin sbloccata', async ({ page }) => {
  const b = board({ hall: { weeks: HALL.weeks, mine: [] } });
  await mockApi(page, { leaderboard: b.handler });
  await seedSave(page, { bestLevel: 3, heroName: 'Nuovo', leaderboard: { player: PLAYER, optIn: true } });
  await openGame(page);
  await toMenu(page);
  await page.locator('#ra-tab-hero').click();
  await expect(page.getByRole('button', { name: /Sblocca: Campione|Unlock: Champion/ })).toHaveCount(0);
  await expect(page.locator('.ra-skin-card', { hasText: /Campione|Champion/ })).toContainText(/1° posto|1st place/);
});

test('senza server la classifica si dichiara spenta, il resto funziona', async ({ page }) => {
  await mockApi(page);
  await openGame(page);
  await toMenu(page);
  await page.locator('#ra-tab-board').click();
  await expect(page.locator('.ra-page--board .ra-text').nth(1)).toBeVisible();
  await expect(page.locator('.ra-board-row')).toHaveCount(0);
});
