// A small Game Boy-style music engine on Web Audio.
//
// Four channels, like the handheld the RetroAvia brand is built around:
//   lead  pulse wave (duty 12.5/25/50 %), with a delayed vibrato
//   arp   pulse wave, chords played as fast arpeggios or broken chords
//   bass  the "wave" channel: a 4-bit stepped triangle
//   drums noise channel: kick, snare, hats
//
// Songs are compiled once into per-step events (audio/songs.js) and played
// by a look-ahead scheduler on the audio clock, so timing never depends on
// the frame rate. Every song has its own gain node, so switching tracks is a
// short crossfade instead of a hard cut.

const LOOKAHEAD = 0.14;   // seconds of audio scheduled ahead
const TICK_MS = 30;       // how often the scheduler wakes up

export function noteFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Band-limited pulse wave of a given duty cycle (Fourier series). */
function pulseWave(ctx, duty, harmonics = 40) {
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let n = 1; n <= harmonics; n++) {
    real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

/** The wave channel's 32-step, 4-bit triangle, turned into harmonics with a
 * small DFT — the slightly gritty bass of the handheld, not a clean sine. */
function steppedTriangle(ctx, harmonics = 16) {
  const N = 32;
  const samples = Array.from({ length: N }, (_, i) => {
    const v = i < N / 2 ? i / (N / 2) : 2 - i / (N / 2);   // 0..1..0
    return Math.round(v * 15) / 15 * 2 - 1;                // 4-bit
  });
  const real = new Float32Array(harmonics + 1);
  const imag = new Float32Array(harmonics + 1);
  for (let k = 1; k <= harmonics; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) {
      re += samples[i] * Math.cos((2 * Math.PI * k * i) / N);
      im += samples[i] * Math.sin((2 * Math.PI * k * i) / N);
    }
    real[k] = (2 * re) / N;
    imag[k] = (2 * im) / N;
  }
  return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
}

function noiseBuffer(ctx, seconds = 1, periodic = false) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  if (!periodic) {
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  } else {
    // 7-bit LFSR noise: the metallic "tsh" of the handheld's hi-hats
    let lfsr = 0x7f;
    const step = Math.max(1, Math.round(ctx.sampleRate / 16000));
    let v = 1;
    for (let i = 0; i < len; i++) {
      if (i % step === 0) {
        const bit = (lfsr ^ (lfsr >> 1)) & 1;
        lfsr = (lfsr >> 1) | (bit << 6);
        v = lfsr & 1 ? 1 : -1;
      }
      d[i] = v;
    }
  }
  return buf;
}

export class Chiptune {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.dest = destination;
    this.waves = {
      12: pulseWave(ctx, 0.125),
      25: pulseWave(ctx, 0.25),
      50: pulseWave(ctx, 0.5),
      tri: steppedTriangle(ctx)
    };
    this.white = noiseBuffer(ctx, 1, false);
    this.metal = noiseBuffer(ctx, 0.5, true);
    this.current = null;     // { song, bus, step, next, timer }
    this.tempoScale = 1;
    this.muted = false;
  }

  get playingName() {
    return this.current?.song.name || null;
  }

  /** Starts `song` (compiled, see songs.js). Same song already playing: no-op. */
  play(song, { fade = 0.6 } = {}) {
    if (!song) return;
    if (this.current && this.current.song === song) return;
    this.stop(fade);
    const bus = this.ctx.createGain();
    const now = this.ctx.currentTime;
    bus.gain.setValueAtTime(0.0001, now);
    bus.gain.exponentialRampToValueAtTime(1, now + Math.max(0.05, fade * 0.6));
    bus.connect(this.dest);
    const state = { song, bus, step: 0, next: now + 0.08, timer: null };
    state.timer = setInterval(() => this._tick(state), TICK_MS);
    this.current = state;
    this._tick(state);
  }

  stop(fade = 0.6) {
    const s = this.current;
    if (!s) return;
    clearInterval(s.timer);
    const now = this.ctx.currentTime;
    try {
      s.bus.gain.cancelScheduledValues(now);
      s.bus.gain.setValueAtTime(Math.max(0.0001, s.bus.gain.value), now);
      s.bus.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.03, fade));
    } catch { /* context closing */ }
    setTimeout(() => { try { s.bus.disconnect(); } catch { /* already gone */ } }, (fade + 0.6) * 1000);
    this.current = null;
  }

  setTempoScale(k) {
    this.tempoScale = Math.max(0.5, Math.min(2, k || 1));
  }

  _stepDur(song) {
    return 60 / (song.bpm * this.tempoScale) / 4;   // sixteenth notes
  }

  _tick(state) {
    if (this.current !== state) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // coming back from a throttled background tab: skip, never burst
    if (state.next < now - 0.1) state.next = now + 0.05;
    const song = state.song;
    while (state.next < now + LOOKAHEAD) {
      const dur = this._stepDur(song);
      if (!this.muted) {
        const events = song.steps[state.step];
        if (events) for (const ev of events) this._play(ev, state.next, dur, state.bus);
      }
      state.next += dur;
      state.step = (state.step + 1) % song.length;
    }
  }

  // ------------------------------------------------------------ voices

  _play(ev, t, stepDur, bus) {
    switch (ev.ch) {
      case 'drum': this._drum(ev.kind, t, ev.vol, bus); break;
      case 'arp': this._arp(ev, t, stepDur, bus); break;
      default: this._tone(ev, t, stepDur, bus);
    }
  }

  _env(gain, t, len, vol, { attack = 0.004, decay = 0.08, sustain = 0.6, release = 0.05 } = {}) {
    const g = gain.gain;
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(vol, t + attack);
    g.setTargetAtTime(vol * sustain, t + attack, decay / 3);
    const end = t + Math.max(attack + 0.01, len);
    g.setValueAtTime(vol * sustain, end);
    g.linearRampToValueAtTime(0.0001, end + release);
    return end + release;
  }

  _tone(ev, t, stepDur, bus) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.waves[ev.wave] || this.waves[25]);
    osc.frequency.setValueAtTime(ev.freq, t);
    const len = ev.len * stepDur * (ev.gate ?? 0.92);
    if (ev.vib && len > 0.25) {
      // delayed vibrato on long lead notes
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(ev.freq * 0.012, t + Math.min(0.35, len * 0.6));
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + len + 0.1);
    }
    if (ev.slide) osc.frequency.exponentialRampToValueAtTime(ev.freq * ev.slide, t + len);
    const g = ctx.createGain();
    const end = this._env(g, t, len, ev.vol, ev.env);
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(end + 0.02);
  }

  /** Chords: `mode: 'fast'` cycles the chord tones at 60 Hz on one voice
   * (the classic handheld "shimmering chord"); 'broken' plays them as
   * sixteenths across the note's length. */
  _arp(ev, t, stepDur, bus) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.waves[ev.wave] || this.waves[12]);
    const len = ev.len * stepDur * 0.96;
    const notes = ev.freqs;
    const rate = ev.mode === 'fast' ? 1 / 60 : stepDur;
    let i = 0;
    for (let tt = t; tt < t + len; tt += rate) {
      osc.frequency.setValueAtTime(notes[i % notes.length], tt);
      i++;
    }
    const g = ctx.createGain();
    const end = this._env(g, t, len, ev.vol, ev.env || { attack: 0.004, decay: 0.2, sustain: 0.55, release: 0.04 });
    osc.connect(g).connect(bus);
    osc.start(t);
    osc.stop(end + 0.02);
  }

  _drum(kind, t, vol, bus) {
    const ctx = this.ctx;
    if (kind === 'k') {
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(this.waves.tri);
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol * 1.6, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(g).connect(bus);
      osc.start(t);
      osc.stop(t + 0.18);
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = kind === 's' ? this.white : this.metal;
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    let len;
    if (kind === 's') {
      filter.type = 'bandpass'; filter.frequency.value = 1900; filter.Q.value = 0.8;
      len = 0.16;
      g.gain.setValueAtTime(vol * 1.4, t);
    } else {
      filter.type = 'highpass'; filter.frequency.value = 6500;
      len = kind === 'o' ? 0.22 : 0.045;
      g.gain.setValueAtTime(vol * (kind === 'o' ? 0.55 : 0.5), t);
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(filter).connect(g).connect(bus);
    src.start(t, Math.random() * 0.3);
    src.stop(t + len + 0.02);
    if (kind === 's') {
      // body of the snare: a short falling pulse tone
      const osc = ctx.createOscillator();
      osc.setPeriodicWave(this.waves[50]);
      osc.frequency.setValueAtTime(220, t);
      osc.frequency.exponentialRampToValueAtTime(120, t + 0.06);
      const og = ctx.createGain();
      og.gain.setValueAtTime(vol * 0.35, t);
      og.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      osc.connect(og).connect(bus);
      osc.start(t);
      osc.stop(t + 0.08);
    }
  }
}
