// Languages: Italian and English must say the same things. The two
// dictionaries have the same keys and placeholders, every key the code asks
// for exists, the story, the quiz and the levels are complete in English, and
// every screen renders with no raw key left on it.
//   node test/i18n.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { installGlobals, uiRoot, canvas, flush } from './harness.mjs';
installGlobals();

const { _DICTS, t, tn, ordinal, detectLang, setLang, lang } = await import('../src/i18n/index.js');
const { STORY } = await import('../src/narrative/story.js');
const { STORY_EN } = await import('../src/narrative/story.en.js');
const { QUIZ_QUESTIONS } = await import('../src/narrative/quiz.js');
const { QUIZ_EN } = await import('../src/narrative/quiz.en.js');
const { LEVELS, TUTORIAL_LEVEL } = await import('../src/world/levels.js');
const { CLASSES } = await import('../src/world/classes.js');
const { SKINS } = await import('../src/world/skins.js');
const { BOSS_NAMES } = await import('../src/entities/bosses.js');
const { ACTIONS } = await import('../src/core/InputManager.js');

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (s) => console.log(`\n── ${s}`);

// ------------------------------------------------------------ dictionaries
section('Dizionari');
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
const it = new Map(flat(_DICTS.it)), en = new Map(flat(_DICTS.en));
const onlyIt = [...it.keys()].filter((k) => !en.has(k));
const onlyEn = [...en.keys()].filter((k) => !it.has(k));
check('le chiavi coincidono', !onlyIt.length && !onlyEn.length, `solo it: ${onlyIt.slice(0, 5)} · solo en: ${onlyEn.slice(0, 5)}`);
const holes = (v) => [...String(v).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const badHoles = [...it.keys()].filter((k) => en.has(k)).filter((k) => {
  const a = it.get(k), b = en.get(k);
  if (Array.isArray(a) !== Array.isArray(b)) return true;
  if (Array.isArray(a)) return a.length !== b.length || a.some((x, i) => holes(x) !== holes(b[i]));
  return holes(a) !== holes(b);
});
check('stessi segnaposto {…} in entrambe le lingue', badHoles.length === 0, badHoles.slice(0, 5).join(', '));
const empty = [...it, ...en].filter(([, v]) => (Array.isArray(v) ? !v.length : !String(v).trim()));
check('nessun testo vuoto', empty.length === 0, empty.slice(0, 3).map(([k]) => k).join(', '));
const italianInEnglish = [...en].filter(([k, v]) => /[àèìòù]/.test(Array.isArray(v) ? v.join(' ') : v) && !k.startsWith('keys.'));
check('nessuna lettera accentata italiana nei testi inglesi', italianInEnglish.length === 0, italianInEnglish.slice(0, 3).map(([k]) => k).join(', '));

// --------------------------------------------------------- keys in the code
section('Chiavi usate dal codice');
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(`${dir}/${d.name}`) : d.name.endsWith('.js') ? [`${dir}/${d.name}`] : []));
const used = new Set();
const dynamic = [];
for (const f of walk('src')) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\btn?\(\s*'([a-zA-Z0-9_.]+)'/g)) used.add(m[1]);
  for (const m of src.matchAll(/\btn?\(\s*`([^`]+)`/g)) dynamic.push(m[1]);
}
// the dynamic keys, expanded over the values they can take
const expand = {
  'class.${cls.id}.': CLASSES.flatMap((c) => ['name', 'tagline', 'description'].map((f) => `class.${c.id}.${f}`)),
  'skin.${skin.id}.': SKINS.flatMap((s) => ['name', 'note'].map((f) => `skin.${s.id}.${f}`)),
  'boss.': Object.keys(BOSS_NAMES).map((k) => `boss.${k}`),
  'actions.': ACTIONS.map((a) => `actions.${a}`),
  'menu.': ['play', 'hero', 'board', 'rewards', 'settings', 'info'].map((p) => `menu.${p}`),
  'quiz.cat.': ['trivia', 'supereroi', 'logica', 'vero_falso'].map((c) => `quiz.cat.${c}`),
  'feedback.kind.': ['problem', 'opinion', 'idea'].map((k) => `feedback.kind.${k}`),
  'results.star': [0, 1, 2].map((i) => `results.star${i}`),
  'ability.': ['doubleJump', 'dash', 'pound'].map((a) => `ability.${a}`),
  '${key}_': [],
  'bossbar.': ['patrol', 'chargeTelegraph', 'charge', 'telegraph', 'attack', 'vulnerable', 'defeated'].flatMap((s) => [1, 2, 3, 4].filter((p) => s !== 'patrol' || p > 1).map((p) => `bossbar.${s}${p}`))
};
for (const d of dynamic) {
  const hit = Object.entries(expand).find(([pre]) => d.startsWith(pre.replace(/\$\{[^}]+\}\.$/, '')) || d.startsWith(pre));
  if (hit) hit[1].forEach((k) => used.add(k));
  else used.add(`?dynamic:${d}`);
}
used.add('results.missing_one'); used.add('results.missing_other');
used.delete('results.missing');
const unknownDyn = [...used].filter((k) => k.startsWith('?dynamic:'));
check('ogni chiave costruita dal codice è conosciuta dal test', unknownDyn.length === 0, unknownDyn.join(', '));
const missing = [...used].filter((k) => !k.startsWith('?') && !it.has(k));
check(`le ${used.size} chiavi usate esistono`, missing.length === 0, missing.slice(0, 8).join(', '));

// ----------------------------------------------------------------- helpers
section('Lingua del browser, ordinali, plurali');
const browserLangs = (list) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { ...globalThis.navigator, languages: list } });
check('senza informazioni: italiano', detectLang() === 'it');
browserLangs(['it-IT', 'en']);
check('browser italiano → italiano', detectLang() === 'it');
browserLangs(['en-US', 'it']);
check('browser inglese → inglese', detectLang() === 'en');
browserLangs(['fr-FR', 'de']);
check('altre lingue → inglese', detectLang() === 'en');
browserLangs(['de-CH', 'it-CH']);
check('la prima lingua che il gioco conosce vince', detectLang() === 'it');
browserLangs(undefined);
check('la scelta del giocatore vince sul browser', detectLang('en') === 'en');
setLang('en');
check('ordinali inglesi', [1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal).join(' ') === '1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 101st');
check('plurali', tn('results.missing', 1) === '1 missing' && tn('results.missing', 3) === '3 missing');
check('i segnaposto si riempiono', t('play.continue', { name: 'Alpha' }) === 'Continue: Alpha');
setLang('it');
check('ordinali italiani', ordinal(3) === '3°');
check('plurali italiani', tn('results.missing', 1) === 'ne manca 1' && tn('results.missing', 2) === 'ne mancano 2');
check('una chiave sconosciuta si vede (non sparisce)', t('non.esiste') === 'non.esiste');

// ---------------------------------------------------------------- content
section('Storia, quiz e livelli in inglese');
check('ogni schermata della storia ha la versione inglese', Object.keys(STORY).every((k) => STORY_EN[k]?.title && STORY_EN[k]?.text && STORY_EN[k]?.actionText));
check('stessa storia, stessi livelli', Object.keys(STORY).every((k) => STORY_EN[k].level === STORY[k].level));
check(`il quiz inglese ha le stesse ${QUIZ_QUESTIONS.length} domande`, QUIZ_EN.length === QUIZ_QUESTIONS.length);
const quizBad = QUIZ_QUESTIONS.map((q, i) => (QUIZ_EN[i]?.answers.length === q.answers.length && QUIZ_EN[i].question && QUIZ_EN[i].fact ? null : i)).filter((x) => x !== null);
check('ogni domanda ha risposte e spiegazione in inglese', quizBad.length === 0, quizBad.join(', '));
const tf = QUIZ_QUESTIONS.map((q, i) => (q.category === 'vero_falso' ? QUIZ_EN[i].answers.join('/') : null)).filter(Boolean);
check('vero/falso restano nell\'ordine True, False', tf.every((a) => a === 'True/False'));
const allLevels = [TUTORIAL_LEVEL, ...LEVELS];
check('ogni livello ha nome e sottotitolo inglesi', allLevels.every((l) => l.nameI18n.en && l.subtitleI18n.en && l.nameI18n.en !== l.nameI18n.it));
check('ogni cartello ha il testo inglese', allLevels.every((l) => l.signs.every((s) => s.linesEn?.length)));
check('i cartelli touch in inglese dove esistono in italiano', allLevels.every((l) => l.signs.every((s) => !s.touchLines || s.touchLinesEn || s.touchLines.join() === s.lines.join())));

// --------------------------------------------------------------- screens
section('Ogni schermata, in entrambe le lingue');
const { Renderer } = await import('../src/core/Renderer.js');
const { Game } = await import('../src/core/Game.js');
const game = new Game(new Renderer(canvas));
const texts = (n) => [n._text || '', ...(n._attrs ? Object.entries(n._attrs).filter(([k]) => k === 'aria-label' || k === 'title' || k === 'placeholder').map(([, v]) => v) : []), ...n.children.flatMap(texts)];
const rawKey = /^[a-z][a-zA-Z]+\.[a-zA-Z0-9_.]+$/;
for (const l of ['it', 'en']) {
  game._applySetting('lang', l);
  check(`lingua attiva: ${l}`, lang() === l);
  const found = new Set();
  const scan = () => texts(uiRoot).map((s) => s.trim()).filter((s) => rawKey.test(s) && !/\.(app|com|js)$/.test(s)).forEach((s) => found.add(s));
  game.showTitle(); scan();
  for (const page of ['play', 'hero', 'board', 'rewards', 'settings', 'info']) { game.showMainMenu(page); await flush(5); scan(); }
  game._openSettings(); scan();
  game.showTutorial(); scan();
  game.save.data.bestLevel = 2;
  game.loadLevel(1, { showIntro: true, resetCheckpoint: true }); scan();
  game.beginPlaying(); scan();
  game.pause(); scan();
  game.resume();
  game.levelTime = 40;
  game.levelComplete();
  await new Promise((r) => setTimeout(r, 900));
  scan();
  game.showQuiz(() => {}); scan();
  game.triggerGameOver(); scan();
  check(`nessuna chiave grezza a schermo (${l})`, found.size === 0, [...found].slice(0, 6).join(', '));
}
game._applySetting('lang', 'it');

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ LINGUE OK');
process.exit(failed ? 1 : 0);
