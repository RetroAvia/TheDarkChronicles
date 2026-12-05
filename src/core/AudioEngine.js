// Procedural Web Audio: every sound effect is synthesised, and the music is
// a Game Boy-style chiptune soundtrack (audio/Chiptune.js + audio/songs.js).
//
// Sound effects are tuned to the key of the music playing: each dimension's
// track has a root and a mode, and chimes/pickups use the pentatonic scale
// of that key (equal temperament, like the music), so a crystal pickup is
// always in tune with the song under it.
// - frequently repeated effects (jump, land, dash, hit...) get small random
//   pitch/length/volume jitter, and chimes use the bright waveform;
// - music and effects go through separate buses (two volume sliders); the
//   boss theme speeds up with every phase of the fight.

import { Chiptune } from '../audio/Chiptune.js';
import { compileSong, DIMENSION_SONG } from '../audio/songs.js';

// Pentatonic scale steps (semitones, with an octave extension) per mode.
const PENTA = {
  major: [0, 2, 4, 7, 9, 12, 14, 16],
  minor: [0, 3, 5, 7, 10, 12, 15, 17]
};

const clamp01 = (v) => (Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : 1);

export class AudioEngine {
  constructor(saveManager) {
    this.save = saveManager;
    this.ctx = null;
    this.master = null;
    this.dry = null;
    this.wet = null;
    this.convolver = null;
    this.root = 220;
    this.mode = 'minor';
    this.music = null;
    this._songs = new Map();
    this._wantSong = null;     // requested before the first user gesture
    this._levelSong = null;
    this._inBoss = false;
    this.enabled = saveManager.data.settings.audio !== false;
    this.musicVolume = clamp01(saveManager.data.settings.musicVolume ?? 1);
    this.sfxVolume = clamp01(saveManager.data.settings.sfxVolume ?? 1);
    this._waveCache = null;
  }

  _ensureContext() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();

    this.master = this.ctx.createGain();
    this.master.gain.value = this.enabled ? 0.7 : 0;
    this.master.connect(this.ctx.destination);

    this.dry = this.ctx.createGain();
    this.dry.gain.value = 1;
    this.dry.connect(this.master);

    this.wet = this.ctx.createGain();
    this.wet.gain.value = 0.22;
    this.convolver = this.ctx.createConvolver();
    this.convolver.buffer = this._buildImpulse(1.9, 2.6);
    this.wet.connect(this.convolver).connect(this.master);

    // Two sub-mixes, so music and sound effects have separate volumes.
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.dry);
    this.sfxBus.connect(this.wet);
    this.musicBus = this.ctx.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.musicBus.connect(this.dry);
    // only a touch of room on the music: chip tunes want to stay dry
    const musicWet = this.ctx.createGain();
    musicWet.gain.value = 0.35;
    this.musicBus.connect(musicWet).connect(this.wet);

    // a fixed trim: the chip tracks sit under the sound effects
    const musicTrim = this.ctx.createGain();
    musicTrim.gain.value = 0.7;
    musicTrim.connect(this.musicBus);
    this.music = new Chiptune(this.ctx, musicTrim);
    this.music.muted = !this.enabled;
  }

  // A raw-noise impulse response reads as a harsh, grainy "tin can" tail —
  // running it through a gentle lowpass before baking it into the buffer
  // (a simple one-pole smoothing pass, cheap and allocation-free) rounds it
  // into something closer to a soft room/hall than white noise.
  _buildImpulse(duration, decay) {
    const rate = this.ctx.sampleRate;
    const length = Math.floor(rate * duration);
    const buffer = this.ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let smoothed = 0;
      const smoothing = 0.12; // lower = smoother/darker tail
      for (let i = 0; i < length; i++) {
        const raw = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
        smoothed += (raw - smoothed) * smoothing;
        data[i] = smoothed;
      }
    }
    return buffer;
  }

  _out(node) {
    node.connect(this.sfxBus);
  }

  _outMusic(node) {
    node.connect(this.musicBus);
  }

  /** Routes through an optional stereo panner when available, else straight
   * to _out — used by the ambient pad's individual voices for width. */
  _outPanned(node, pan = 0, music = false) {
    const out = music ? (n) => this._outMusic(n) : (n) => this._out(n);
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      node.connect(p);
      out(p);
      return p;
    }
    out(node);
    return node;
  }

  /** Builds (and caches) a custom additive-synthesis PeriodicWave — a real
   * harmonic series instead of a bare sine/triangle, so tones have actual
   * "body" to them. 'warm' rolls off fast (soft, cello/horn-like, for the
   * pad's low anchor voices); 'bright' keeps more upper harmonics alive
   * (glassy/bell-like, for the pad's moving voices and for _bell()). */
  _wave(kind) {
    if (!this.ctx) return null;
    if (!this._waveCache) this._waveCache = {};
    if (this._waveCache[kind]) return this._waveCache[kind];
    const harmonics = kind === 'bright'
      ? [0, 1, 0.62, 0.48, 0.34, 0.26, 0.19, 0.13, 0.09, 0.06, 0.04]
      : [0, 1, 0.5, 0.28, 0.16, 0.09, 0.05, 0.025, 0.012];
    const real = new Float32Array(harmonics.length);
    const imag = new Float32Array(harmonics);
    const wave = this.ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    this._waveCache[kind] = wave;
    return wave;
  }

  /** Call on first user gesture to satisfy autoplay policies. */
  unlock() {
    this._ensureContext();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this._wantSong) {
      const { name, transpose } = this._wantSong;
      this._wantSong = null;
      this._playSong(name, transpose);
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.music) this.music.muted = !enabled;
    this.save.setSetting('audio', enabled);
    if (this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(enabled ? 0.7 : 0, now + 0.15);
    }
  }

  toggle() {
    this.setEnabled(!this.enabled);
    return this.enabled;
  }

  _rampBus(bus, value) {
    if (!bus || !this.ctx) return;
    const now = this.ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(value, now + 0.08);
  }

  setMusicVolume(v) {
    this.musicVolume = clamp01(v);
    this.save.setSetting('musicVolume', this.musicVolume);
    this._rampBus(this.musicBus, this.musicVolume);
  }

  setSfxVolume(v) {
    this.sfxVolume = clamp01(v);
    this.save.setSetting('sfxVolume', this.sfxVolume);
    this._rampBus(this.sfxBus, this.sfxVolume);
  }

  // ---------------------------------------------------------------- music

  _song(name, transpose = 0) {
    const key = `${name}@${transpose}`;
    let song = this._songs.get(key);
    if (!song) {
      song = compileSong(name, transpose);
      this._songs.set(key, song);
    }
    return song;
  }

  /** Plays a song, or remembers it until the first user gesture unlocks
   * audio (browsers refuse to start sound before one). */
  _playSong(name, transpose = 0) {
    const song = this._song(name, transpose);
    this.root = song.root;
    this.mode = song.mode;
    if (!this.music) { this._wantSong = { name, transpose }; return; }
    this.music.setTempoScale(1);
    this.music.play(song);
  }

  /** Title theme (main menu). */
  playTitle() {
    this._levelSong = null;
    this._inBoss = false;
    this._playSong('title');
  }

  /** The dimension's own track (1-8; 0 = tutorial). Kept under its old name:
   * this used to start an ambient pad. */
  startAmbient(dimension = 1) {
    this._inBoss = false;
    this._levelSong = DIMENSION_SONG[dimension] || 'alpha';
    this._playSong(this._levelSong);
  }

  stopAmbient() {
    this._wantSong = null;
    this._inBoss = false;
    this.music?.stop(0.5);
  }

  /** Boss fight: the boss theme, transposed into the key of the dimension
   * the fight happens in (so the effects stay in tune). */
  startBossPulse() {
    if (this._inBoss) return;
    this._inBoss = true;
    const song = this._levelSong ? this._song(this._levelSong) : null;
    const semis = song ? Math.round(12 * Math.log2(song.root / 220)) : 0;
    const transpose = ((semis + 6) % 12 + 12) % 12 - 6;   // nearest octave
    this._playSong('boss', transpose);
  }

  /** Each phase of the fight speeds the boss theme up. */
  setBossIntensity(phase) {
    this.music?.setTempoScale([1, 1, 1.06, 1.12, 1.2][phase] || 1);
  }

  /** Boss beaten (or fight over): back to the dimension's track. */
  stopBossPulse() {
    if (!this._inBoss) return;
    this._inBoss = false;
    this.music?.setTempoScale(1);
    if (this._levelSong) this._playSong(this._levelSong);
  }

  /** A note of the current key's pentatonic scale (degree 0 = root). */
  scaleFreq(degree, octave = 0) {
    const steps = PENTA[this.mode] || PENTA.minor;
    const n = steps.length;
    const idx = ((degree % n) + n) % n;
    const wrap = Math.floor(degree / n);
    return this.root * Math.pow(2, steps[idx] / 12 + octave + wrap);
  }

  /** Small pseudo-random jitter helper — keeps repeated SFX from sounding
   * like the exact same sample played back a thousand times. `cents` is a
   * detune spread (±cents/2), `time`/`gain` are fractional spreads applied
   * multiplicatively. */
  _jitter({ cents = 25, time = 0, gain = 0 } = {}) {
    return {
      detune: (Math.random() * 2 - 1) * cents,
      durMult: 1 + (Math.random() * 2 - 1) * time,
      gainMult: 1 + (Math.random() * 2 - 1) * gain
    };
  }

  _tone({ type = 'sine', freq = 440, start = 0, dur = 0.22, gain = 0.18, freqEnd = null, attack = 0.012, detune = 0, wave = null }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + start;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    const periodicWave = wave ? this._wave(wave) : null;
    if (periodicWave) osc.setPeriodicWave(periodicWave);
    else osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t0 + dur);
    osc.detune.value = detune;
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(Math.max(gain, 0.0001), t0 + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    this._out(amp);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** A "bell": fundamental + a soft octave partial, both on the 'bright'
   * additive waveform — every pickup/checkpoint/quiz/goal/reward chime. */
  _bell({ freq, start = 0, dur = 0.5, gain = 0.16 }) {
    if (!this.ctx) return;
    this._tone({ wave: 'bright', freq, start, dur, gain, attack: 0.006 });
    this._tone({ wave: 'bright', freq: freq * 2, start: start + 0.01, dur: dur * 0.7, gain: gain * 0.3, attack: 0.006 });
  }

  /** A soft sine "body" laid under a percussive hit — thickens jump/land/dash
   * without changing their character, so they read as fuller instead of a
   * bare single-oscillator beep. */
  _body({ freq, start = 0, dur = 0.16, gain = 0.07 }) {
    this._tone({ type: 'sine', freq, start, dur, gain, attack: 0.008 });
  }

  _noiseBurst({ start = 0, dur = 0.1, gain = 0.14, lpFreq = 2200, hp = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + start;
    const bufferSize = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 1.4);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lpFreq;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    let chain = src.connect(lp);
    if (hp) {
      const hpF = this.ctx.createBiquadFilter();
      hpF.type = 'highpass';
      hpF.frequency.value = hp;
      chain = chain.connect(hpF);
    }
    chain.connect(amp);
    this._out(amp);
    src.start(t0);
  }

  _arp(degrees, { start = 0, spacing = 0.09, dur = 0.4, gain = 0.15, type = 'sine', octave = 0 } = {}) {
    degrees.forEach((deg, i) => {
      this._bell({ freq: this.scaleFreq(deg, octave), start: start + i * spacing, dur, gain });
      void type;
    });
  }

  play(name) {
    if (!this.ctx || !this.enabled) return;
    switch (name) {
      case 'jump': {
        const j = this._jitter({ cents: 35, time: 0.12, gain: 0.15 });
        this._tone({
          type: 'triangle', freq: this.scaleFreq(0, 1), freqEnd: this.scaleFreq(3, 1),
          dur: 0.13 * j.durMult, gain: 0.14 * j.gainMult, attack: 0.004, detune: j.detune
        });
        this._body({ freq: this.scaleFreq(0, 0), start: 0, dur: 0.1, gain: 0.045 });
        break;
      }
      case 'doubleJump': {
        const j = this._jitter({ cents: 30, time: 0.1, gain: 0.12 });
        this._bell({ freq: this.scaleFreq(4, 1) * (1 + j.detune / 1200), dur: 0.18 * j.durMult, gain: 0.13 * j.gainMult });
        this._bell({ freq: this.scaleFreq(7, 1), start: 0.05, dur: 0.2, gain: 0.12 });
        break;
      }
      case 'dash': {
        const j = this._jitter({ cents: 25, time: 0.15, gain: 0.15 });
        this._noiseBurst({ dur: 0.14 * j.durMult, gain: 0.1 * j.gainMult, lpFreq: 4000, hp: 600 });
        this._tone({
          type: 'triangle', freq: this.scaleFreq(5, 1), freqEnd: this.scaleFreq(5, 2),
          dur: 0.14 * j.durMult, gain: 0.1 * j.gainMult, attack: 0.003, detune: j.detune
        });
        break;
      }
      case 'land': {
        const j = this._jitter({ time: 0.25, gain: 0.3 });
        this._noiseBurst({ dur: 0.07 * j.durMult, gain: 0.09 * j.gainMult, lpFreq: 750 + Math.random() * 400 });
        this._body({ freq: this.scaleFreq(-3, 0), start: 0, dur: 0.09, gain: 0.03 });
        break;
      }
      case 'crystal': {
        // Picks from a small set of consonant upper degrees instead of always
        // the same two notes — pickups start to feel like a little melody
        // rather than one repeating jingle over a run with 60+ crystals.
        const degreeChoices = [4, 6, 7, 9];
        const deg = degreeChoices[Math.floor(Math.random() * degreeChoices.length)];
        this._bell({ freq: this.scaleFreq(deg, 1), dur: 0.22, gain: 0.16 });
        this._bell({ freq: this.scaleFreq(deg + 3, 1), start: 0.06, dur: 0.28, gain: 0.13 });
        break;
      }
      case 'shoot': {
        const j = this._jitter({ cents: 20, gain: 0.2 });
        this._tone({ type: 'triangle', freq: this.scaleFreq(2, 1), freqEnd: this.scaleFreq(2, 0), dur: 0.09, gain: 0.09 * j.gainMult, attack: 0.003, detune: j.detune });
        break;
      }
      case 'hit': {
        const j = this._jitter({ cents: 40, time: 0.15, gain: 0.15 });
        this._tone({ type: 'triangle', freq: 220, freqEnd: 90, dur: 0.2 * j.durMult, gain: 0.15 * j.gainMult, attack: 0.004, detune: j.detune });
        this._noiseBurst({ dur: 0.1, gain: 0.08, lpFreq: 650 + Math.random() * 300 });
        break;
      }
      case 'death':
        this._tone({ type: 'triangle', freq: 260, freqEnd: 55, dur: 0.65, gain: 0.16, attack: 0.01 });
        break;
      case 'checkpoint':
        this._bell({ freq: this.scaleFreq(3, 1), dur: 0.2, gain: 0.13 });
        this._bell({ freq: this.scaleFreq(5, 1), start: 0.09, dur: 0.3, gain: 0.14 });
        break;
      case 'button': {
        const j = this._jitter({ cents: 15 });
        this._tone({ type: 'triangle', freq: this.scaleFreq(2, 1), dur: 0.05, gain: 0.08, attack: 0.003, detune: j.detune });
        break;
      }
      case 'hover':
        this._tone({ type: 'sine', freq: this.scaleFreq(5, 1), dur: 0.035, gain: 0.04, attack: 0.003 });
        break;
      case 'goal':
        this._arp([0, 2, 4, 7], { spacing: 0.1, dur: 0.4, gain: 0.15, octave: 1 });
        break;
      case 'reward':
        this._arp([0, 2, 4, 5, 7], { spacing: 0.09, dur: 0.5, gain: 0.15, octave: 1 });
        break;
      case 'bossDefeat':
        this._arp([0, 2, 4, 5, 7, 9], { spacing: 0.1, dur: 0.55, gain: 0.16, octave: 1 });
        setTimeout(() => { if (this.ctx) this._arp([0, 4, 7], { spacing: 0, dur: 1.1, gain: 0.12, octave: 2 }); }, 700);
        break;
      case 'gameover':
        this._arp([7, 5, 2, 0], { spacing: 0.16, dur: 0.5, gain: 0.14, octave: 0 });
        break;
      case 'warp':
        this._noiseBurst({ dur: 0.9, gain: 0.11, lpFreq: 2600, hp: 180 });
        this._tone({ type: 'sawtooth', freq: this.scaleFreq(9, 1), freqEnd: this.scaleFreq(0, -1), dur: 0.85, gain: 0.12, attack: 0.05 });
        break;
      case 'warpArrive':
        this._arp([0, 4, 7, 9], { spacing: 0.07, dur: 0.35, gain: 0.15, octave: 1 });
        break;
      case 'quizCorrect':
        this._bell({ freq: this.scaleFreq(4, 1), dur: 0.2, gain: 0.15 });
        this._bell({ freq: this.scaleFreq(9, 1), start: 0.07, dur: 0.3, gain: 0.13 });
        break;
      case 'quizWrong':
        this._tone({ type: 'triangle', freq: 200, freqEnd: 120, dur: 0.28, gain: 0.11, attack: 0.005 });
        break;
      case 'playerShoot': {
        const j = this._jitter({ cents: 20, gain: 0.15 });
        this._noiseBurst({ dur: 0.05, gain: 0.07 * j.gainMult, lpFreq: 5200, hp: 900 });
        this._tone({ type: 'sawtooth', freq: this.scaleFreq(9, 2), freqEnd: this.scaleFreq(4, 2), dur: 0.09, gain: 0.11 * j.gainMult, attack: 0.002, detune: j.detune });
        break;
      }
      case 'bossRoar':
        this._noiseBurst({ dur: 0.5, gain: 0.13, lpFreq: 500, hp: 40 });
        this._tone({ type: 'sawtooth', freq: 90, freqEnd: 46, dur: 0.55, gain: 0.16, attack: 0.01 });
        this._tone({ type: 'triangle', freq: 130, freqEnd: 60, dur: 0.5, gain: 0.1, attack: 0.02 });
        break;
      case 'melee': {
        // A quick whoosh (rising noise) plus a sharp metallic tick, distinct
        // from the ranged shot's laser-y sawtooth — reads as a close blade
        // swing rather than a gunshot.
        const j = this._jitter({ cents: 25, gain: 0.15 });
        this._noiseBurst({ dur: 0.09, gain: 0.09 * j.gainMult, lpFreq: 3400, hp: 500 });
        this._tone({ type: 'triangle', freq: this.scaleFreq(7, 2), freqEnd: this.scaleFreq(4, 2), dur: 0.07, gain: 0.1 * j.gainMult, attack: 0.002, detune: j.detune });
        break;
      }
      case 'bossVulnerable':
        // A bright, unmistakable "now!" chime — the audio half of the
        // vulnerable-window cue (see Boss.justBecameVulnerable), so the
        // opening doesn't rely on spotting a colour change alone.
        this._arp([4, 7, 9], { spacing: 0.06, dur: 0.3, gain: 0.16, octave: 1 });
        break;
      // ------------------------------------------------ phase 4 additions
      case 'wallJump': {
        const j = this._jitter({ cents: 30, time: 0.1, gain: 0.12 });
        this._noiseBurst({ dur: 0.05, gain: 0.06, lpFreq: 1800, hp: 400 });
        this._tone({
          type: 'triangle', freq: this.scaleFreq(2, 1), freqEnd: this.scaleFreq(5, 1),
          dur: 0.12 * j.durMult, gain: 0.13 * j.gainMult, attack: 0.003, detune: j.detune
        });
        break;
      }
      case 'poundStart':
        this._tone({ type: 'triangle', freq: this.scaleFreq(7, 1), freqEnd: this.scaleFreq(7, 2), dur: 0.08, gain: 0.08, attack: 0.003 });
        break;
      case 'poundLand': {
        const j = this._jitter({ time: 0.15, gain: 0.15 });
        this._noiseBurst({ dur: 0.18 * j.durMult, gain: 0.16 * j.gainMult, lpFreq: 520 });
        this._tone({ type: 'triangle', freq: 150, freqEnd: 45, dur: 0.24, gain: 0.18 * j.gainMult, attack: 0.003 });
        break;
      }
      case 'break':
        this._noiseBurst({ dur: 0.22, gain: 0.14, lpFreq: 1600, hp: 200 });
        this._tone({ type: 'square', freq: 180, freqEnd: 70, dur: 0.16, gain: 0.05, attack: 0.002 });
        break;
      case 'token':
        this._arp([4, 7, 9, 11], { spacing: 0.05, dur: 0.3, gain: 0.14, octave: 1 });
        break;
      case 'star':
        this._bell({ freq: this.scaleFreq(7, 1), dur: 0.35, gain: 0.15 });
        this._bell({ freq: this.scaleFreq(9, 1), start: 0.05, dur: 0.4, gain: 0.1 });
        break;
      case 'clang':
        this._tone({ type: 'square', freq: 1320, freqEnd: 980, dur: 0.09, gain: 0.06, attack: 0.001 });
        this._tone({ type: 'triangle', freq: 660, dur: 0.14, gain: 0.08, attack: 0.001 });
        break;
      case 'bomb':
        this._noiseBurst({ dur: 0.3, gain: 0.15, lpFreq: 900 });
        this._tone({ type: 'triangle', freq: 120, freqEnd: 40, dur: 0.3, gain: 0.14, attack: 0.004 });
        break;
      case 'drop':
        this._tone({ type: 'triangle', freq: this.scaleFreq(5, 1), freqEnd: this.scaleFreq(0, 0), dur: 0.2, gain: 0.07, attack: 0.004 });
        break;
      case 'geyser':
        this._noiseBurst({ dur: 0.45, gain: 0.09, lpFreq: 1200, hp: 150 });
        break;
      case 'teleport':
        this._arp([0, 4, 7], { spacing: 0.035, dur: 0.18, gain: 0.11, octave: 2 });
        break;
      case 'toggle':
        this._tone({ type: 'square', freq: this.scaleFreq(0, 1), dur: 0.04, gain: 0.035, attack: 0.002 });
        break;
      case 'crusher':
        this._noiseBurst({ dur: 0.25, gain: 0.13, lpFreq: 420 });
        this._tone({ type: 'triangle', freq: 95, freqEnd: 40, dur: 0.28, gain: 0.15, attack: 0.003 });
        break;
      case 'thunder':
        this._noiseBurst({ dur: 0.5, gain: 0.14, lpFreq: 1400, hp: 60 });
        this._tone({ type: 'sawtooth', freq: 70, freqEnd: 35, dur: 0.45, gain: 0.09, attack: 0.01 });
        break;
      case 'hop':
        this._tone({ type: 'triangle', freq: this.scaleFreq(0, 0), freqEnd: this.scaleFreq(4, 1), dur: 0.12, gain: 0.07, attack: 0.003 });
        break;
      default:
        break;
    }
  }
}
