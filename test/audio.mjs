// Music and sound: the soundtrack compiles, every track is in the key of its
// dimension's sound effects, and the scheduler behaves (look-ahead, song
// switches, boss tempo, background tabs, mute). Runs on a fake AudioContext.
//   node test/audio.mjs
import { compileSong, SONG_NAMES, DIMENSION_SONG, SONGS, parseBar, parseChord, noteToMidi } from '../src/audio/songs.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`  ${ok ? '✓' : '✗'} ${name}${ok || !detail ? '' : ` — ${detail}`}`);
};
const section = (t) => console.log(`\n── ${t}`);

// ------------------------------------------------------------ fake audio
const log = { osc: 0, started: [], ramps: [] };
class Param {
  constructor(v = 0) { this.value = v; }
  setValueAtTime(v) { this.value = v; return this; }
  linearRampToValueAtTime(v, t) { log.ramps.push([v, t]); this.value = v; return this; }
  exponentialRampToValueAtTime(v, t) { log.ramps.push([v, t]); this.value = v; return this; }
  setTargetAtTime() { return this; }
  cancelScheduledValues() { return this; }
}
class Node {
  constructor() { this.gain = new Param(1); this.frequency = new Param(440); this.detune = new Param(0); this.Q = new Param(1); this.pan = new Param(0); }
  connect(n) { return n; }
  disconnect() {}
}
class Osc extends Node {
  setPeriodicWave() {}
  start(t) { log.osc++; log.started.push(t); }
  stop() {}
}
class FakeCtx {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = new Node(); }
  createGain() { return new Node(); }
  createOscillator() { return new Osc(); }
  createBiquadFilter() { return new Node(); }
  createConvolver() { return new Node(); }
  createStereoPanner() { return new Node(); }
  createPeriodicWave() { return {}; }
  createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { const n = new Node(); n.start = (t) => { log.started.push(t); }; n.stop = () => {}; return n; }
  resume() {}
}
globalThis.window = { AudioContext: FakeCtx };

const { AudioEngine } = await import('../src/core/AudioEngine.js');
const { Chiptune } = await import('../src/audio/Chiptune.js');
const save = { data: { settings: { audio: true, musicVolume: 1, sfxVolume: 1 } }, setSetting() {} };

// ----------------------------------------------------------------- songs
section('Colonna sonora');
let compiled = 0;
for (const n of SONG_NAMES) {
  try { compileSong(n); compiled++; } catch (e) { check(`${n} si compila`, false, e.message); }
}
check(`${compiled} brani, ogni battuta di 16 sedicesimi`, compiled === SONG_NAMES.length && compiled >= 10);
check('un brano per ogni dimensione, più titolo e boss', DIMENSION_SONG.slice(1).every((n) => SONGS[n]) && SONGS.title && SONGS.boss);
const ROOTS = [220.0, 246.94, 196.0, 261.63, 174.61, 207.65, 185.0, 233.08]; // the SFX roots of dimensions 1-8
check('ogni brano è nella tonalità degli effetti della sua dimensione',
  DIMENSION_SONG.slice(1).every((n, i) => Math.abs(compileSong(n).root - ROOTS[i]) < 0.05));
{
  // no melody note outside the key (harmonic minor allowed) except written
  // chromatic passing notes, which must be short
  const MAJ = [0, 2, 4, 5, 7, 9, 11], MIN = [0, 2, 3, 5, 7, 8, 10, 11];
  const bad = [];
  for (const [name, s] of Object.entries(SONGS)) {
    const tonic = noteToMidi(s.rootNote) % 12;
    const scale = (s.mode === 'major' ? MAJ : MIN).map((x) => (x + tonic) % 12);
    s.melody.forEach((bar, i) => {
      const chord = parseChord(s.chords[i]);
      const tones = chord.intervals.map((x) => (x + chord.root) % 12);
      for (const n of parseBar(bar)) {
        const pc = n.midi % 12;
        if (!scale.includes(pc) && !tones.includes(pc) && n.len > 2) bad.push(`${name} battuta ${i + 1}`);
      }
    });
  }
  check('nessuna nota lunga fuori tonalità', bad.length === 0, bad.join(', '));
}
check('il tema del boss si traspone restando lo stesso brano', compileSong('boss', 3).length === compileSong('boss').length);

// ---------------------------------------------------------------- engine
section('Motore musicale');
{
  const ctx = new FakeCtx();
  const chip = new Chiptune(ctx, ctx.destination);
  const song = compileSong('alpha');
  log.osc = 0;
  chip.play(song);
  check('suona subito, con qualche nota in anticipo', log.osc > 0);
  const firstBatch = log.osc;
  // the scheduler wakes up every 30 ms: advance the clock the same way
  for (let t = 0; t < 2; t += 0.03) { ctx.currentTime = t; chip._tick(chip.current); }
  check("continua nel tempo", log.osc > firstBatch + 10, `${log.osc - firstBatch} note in 2 s`);
  // look-ahead: nothing is ever scheduled further than ~0.2 s ahead
  check('programma al massimo 0,2 s in anticipo', Math.max(...log.started) <= ctx.currentTime + 0.25);
  // coming back from a background tab: no burst of stale notes
  chip.current.next = -50;
  const before = log.osc;
  chip._tick(chip.current);
  check('dopo una scheda in background non recupera tutte le note perse', log.osc - before < 40, `${log.osc - before} note`);
  // tempo
  const d1 = chip._stepDur(song);
  chip.setTempoScale(1.2);
  check('il tempo accelera (fasi del boss)', chip._stepDur(song) < d1);
  // switching songs: same song is a no-op, a new one crossfades
  const state = chip.current;
  chip.play(song);
  check('richiedere lo stesso brano non lo fa ripartire', chip.current === state);
  chip.play(compileSong('beta'));
  check('cambiare brano fa partire il nuovo', chip.current !== state && chip.current.song.name === 'beta');
  chip.muted = true;
  const m0 = log.osc;
  ctx.currentTime = 4;
  chip._tick(chip.current);
  check('con l\'audio spento non programma note', log.osc === m0);
  chip.stop(0);
  check('stop ferma il brano', chip.current === null);
}

section('AudioEngine');
{
  const audio = new AudioEngine(save);
  audio.playTitle();
  check('il tema del titolo aspetta il primo gesto dell\'utente', audio.music === null && audio._wantSong?.name === 'title');
  audio.unlock();
  check('e parte appena l\'audio è sbloccato', audio.music?.playingName === 'title');
  audio.startAmbient(4);
  check('la Dimensione Delta suona il suo brano', audio.music.playingName === 'delta');
  check('gli effetti sono nella tonalità del brano (Do)', Math.abs(audio.scaleFreq(0) - 261.63) < 0.05);
  check('scala minore: il secondo grado è una terza minore', Math.abs(audio.scaleFreq(1) / audio.scaleFreq(0) - Math.pow(2, 3 / 12)) < 1e-6);
  audio.startBossPulse();
  check('il boss suona il suo tema, trasposto in Do', audio.music.playingName === 'boss@3' && Math.abs(audio.root - 261.63) < 0.05);
  audio.setBossIntensity(4);
  check('fase 4: tema del boss più veloce', audio.music.tempoScale > 1.1);
  audio.stopBossPulse();
  check('boss sconfitto: torna il brano della dimensione', audio.music.playingName === 'delta' && audio.music.tempoScale === 1);
  audio.startAmbient(7);
  audio.startBossPulse();
  check('trasposizione verso l\'ottava più vicina (Eta, Fa#)', audio.music.playingName === 'boss@-3');
  audio.setEnabled(false);
  check('audio disattivato: la musica si ferma davvero', audio.music.muted === true);
  audio.stopAmbient();
}

console.log(failed ? `\n❌ ${failed} CONTROLLI FALLITI` : '\n✅ MUSICA E AUDIO OK');
process.exit(failed ? 1 : 0);
