// Progression: stars, RetroAvia tokens, the wardrobe, records, the save
// migration from v4.0, the results screen and the pilot feedback kit.
//   node test/progress.mjs
import { installGlobals, canvas, uiRoot, flush } from './harness.mjs';
installGlobals();

const { SaveManager, LEVELS_VERSION } = await import('../src/core/SaveManager.js');
const { SKINS } = await import('../src/world/skins.js');
const { Renderer } = await import('../src/core/Renderer.js');
const { Game } = await import('../src/core/Game.js');
const { feedbackText } = await import('../src/ui/Feedback.js');
const { lockText } = await import('../src/ui/menu/HeroPage.js');
const { setLang } = await import('../src/i18n/index.js');

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (t) => console.log(`\n── ${t}`);
const KEY = 'retroavia.dimensions.v4';

// ---------------------------------------------------------- migration
section('Salvataggio: dalla v4.0');
localStorage.setItem(KEY, JSON.stringify({
  heroName: 'Gabri', bestLevel: 5, bestScore: 22000,
  levelStats: { 1: { bestScore: 5000, cleared: true, bestTime: 7.4 }, 2: { bestScore: 6000, cleared: true, bestTime: 9.1 } },
  rewardCodes: { midpoint: 'RETRO3-0ZK7Q2XM-H8TPWA' }, unlockedRewards: ['RETRO3-0ZK7Q2XM-H8TPWA'],
  abilities: { doubleJump: true, dash: true }, settings: { audio: false }
}));
let save = new SaveManager();
check('progresso e codici restano', save.data.bestLevel === 5 && save.getRewardCode('midpoint') === 'RETRO3-0ZK7Q2XM-H8TPWA' && save.data.heroName === 'Gabri');
check('i record dei vecchi livelli (molto più corti) vengono azzerati', save.data.levelStats[1].bestTime === undefined && save.data.levelStats[1].cleared === true);
check('le impostazioni restano', save.data.settings.audio === false);
check('il salvataggio conosce la nuova versione dei livelli', save.data.levelsVersion === LEVELS_VERSION);
check('guardaroba di partenza: skin classica indossata', save.data.skins.equipped === 'classic' && save.data.skins.owned.join() === 'classic');
save.save();
save = new SaveManager();
check('ricaricando, i record nuovi non vengono più toccati', save.data.levelsVersion === LEVELS_VERSION);

// ------------------------------------------------------------- stars
section('Stelle e record');
let r = save.recordLevelResult(1, 3000, true, 80, [true, false, false]);
check('prima volta: una stella nuova', r.newStars.join() === 'true,false,false' && r.newBestTime);
r = save.recordLevelResult(1, 3500, true, 50, [true, true, true]);
check('poi le altre due', r.newStars.join() === 'false,true,true' && save.getStars(1).every(Boolean));
r = save.recordLevelResult(1, 1000, true, 90, [true, false, false]);
check('una partita peggiore non toglie stelle né record', save.getStars(1).every(Boolean) && save.data.levelStats[1].bestTime === 50 && !r.newBestTime);
check('conteggio totale delle stelle', save.totalStars() === 3);

// ------------------------------------------------------------ tokens
section('Gettoni e guardaroba');
check('un gettone si prende una volta sola', save.collectToken(1, 0) === true && save.collectToken(1, 0) === false);
save.collectToken(1, 2); save.collectToken(3, 1);
check('gettoni trovati: 3', save.tokensEarned() === 3);
check('ogni boss sconfitto vale un gettone (la prima volta)', save.markBossDefeated('wind') === true && save.markBossDefeated('wind') === false && save.tokensEarned() === 4);
const verde = SKINS.find((s) => s.id === 'verde');
check('una skin da 4 gettoni è acquistabile con 4', save.skinLock('verde') === null && save.unlockSkin('verde'));
check('il saldo scende del prezzo', save.tokenBalance() === 0);
check('senza gettoni le altre restano chiuse', save.skinLock('viola') === `tokens:${SKINS.find((s) => s.id === 'viola').price}` && !save.unlockSkin('viola'));
check('la skin Oro chiede le stelle', save.skinLock('oro') === 'stars:20');
check('la skin Ombra chiede di battere l\'Entità Suprema', save.skinLock('ombra') === 'boss:entity');
save.markBossDefeated('entity');
check('battuta l\'Entità, Ombra si sblocca (gratis)', save.skinLock('ombra') === null && save.unlockSkin('ombra'));
check('la skin Campione chiede una settimana al primo posto', save.skinLock('campione') === 'champion' && !save.unlockSkin('campione'));
check('l\'albo d\'oro la rende disponibile (una volta sola per settimana e dimensione)',
  save.addChampionWeeks([{ week: '2026-W39', level: 3 }]) === 1 && save.addChampionWeeks([{ week: '2026-W39', level: 3 }, { week: 'rotto', level: 1 }]) === 0 &&
  save.skinLock('campione') === null && save.unlockSkin('campione'));
check('si indossa solo una skin posseduta', save.equipSkin('verde') && !save.equipSkin('notte') && save.equippedSkin.id === 'verde');
check('il blocco si legge in italiano', lockText('tokens:4') === '4 gettoni' && lockText('boss:entity') === "batti L'Entità Suprema" && lockText('champion') === '1° posto in una settimana');
setLang('en');
check('… e in inglese', lockText('stars:20') === '20 stars' && lockText('boss:entity') === 'beat The Supreme Entity' && lockText('champion') === '1st place in a week');
setLang('it');
check('nessun nome di marchio nelle skin', SKINS.every((s) => !/game ?boy|nintendo|casio|atomic/i.test(`${s.name} ${s.note}`)));
check('i prezzi in gettoni stanno nei gettoni esistenti (24 nascosti + 4 boss)', SKINS.reduce((n, s) => n + (s.price || 0), 0) <= 28);
save.reset();
check('azzerare i progressi tiene codici, gettoni, guardaroba e albo d\'oro', save.getRewardCode('midpoint') && save.tokensEarned() >= 4 && save.data.skins.owned.includes('verde') && save.data.leaderboard.champion.includes('2026-W39:3') && save.data.bestLevel === 1);

// ----------------------------------------------------- results flow
section('Fine livello: risultati e parere');
localStorage.removeItem(KEY);
const renderer = new Renderer(canvas);
const game = new Game(renderer);
game.save.data.bestLevel = 9;
game.heroName = 'Tester';
game.loadLevel(1, { showIntro: false, resetCheckpoint: true });
game.beginPlaying();
game.levelTime = game.level.data.par - 5;
game.level.collectibles.forEach((c) => { c.collected = true; });
const tk = game.level.tokens[0];
game.player.x = tk.x; game.player.y = tk.renderY - 10;
game._resolveTokens();
game._runStats.falls = 2; game._runStats.deathsAt.push(1300);
game.levelComplete();
await flush(40);
await new Promise((res) => setTimeout(res, 900));
check('dopo il portale arrivano i risultati', game.state === 'results', game.state);
const stars = uiRoot.querySelectorAll('.ra-star');
check('tre stelle, tutte prese (traguardo, cristalli, tempo)', stars.length === 3 && game.save.getStars(1).every(Boolean));
check('il gettone trovato è salvato', game.save.hasToken(1, 0));
(uiRoot.querySelectorAll('.ra-btn--primary').at(-1)).click();
check('dopo i risultati si va dritti alla storia (il modulo pilota non si apre più da solo)', game.state === 'story', game.state);
const text = feedbackText({ kind: 'problem', rating: 4, note: 'il salto si blocca', heroName: 'Tester', touch: true, stats: { ...game._lastRunStats } });
check('la segnalazione contiene tipo, voto e testo', /Un problema/.test(text) && /4\/5/.test(text) && /il salto si blocca/.test(text));
check('e i dati del dispositivo e dell\'ultima partita', /v\d+\.\d+\.\d+/.test(text) && /cadute 2/.test(text) && /Punti difficili \(x\): 1300/.test(text));
setLang('en');
check('la segnalazione in inglese', /A problem/.test(feedbackText({ kind: 'problem', note: 'x', touch: false })));
setLang('it');

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ PROGRESSIONE OK');
process.exit(failed ? 1 : 0);
