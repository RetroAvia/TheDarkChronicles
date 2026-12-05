// The soundtrack: title theme, one track per dimension, the boss theme.
//
// Each song is written as a chord progression (one chord per bar) and a lead
// melody (sixteenth-note grid, 16 steps per bar); bass, chords and drums are
// generated from the progression in the style named by the song. Keys match
// the sound effects of each dimension (AudioEngine DIMENSION_ROOTS), so a
// crystal chime is always in tune with the music under it.
//
// Melody syntax: "A4/4" = A4 held for 4 steps, "." = one step of rest,
// ".3" = three steps. Every bar must add up to 16 steps (test/audio.mjs).
// Each song is 8 written bars, played twice with a variation (see
// compileSong): about 30-40 seconds before the loop repeats.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + PC[m[1]] + acc;
}

const QUALITY = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11],
  sus2: [0, 2, 7], sus4: [0, 5, 7], dim: [0, 3, 6]
};

export function parseChord(sym) {
  const m = /^([A-G])([#b]?)(.*)$/.exec(sym);
  if (!m) throw new Error(`bad chord ${sym}`);
  const q = QUALITY[m[3]];
  if (!q) throw new Error(`bad chord quality ${sym}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return { root: (PC[m[1]] + acc + 12) % 12, intervals: q };
}

/** "A4/4 . C5/2" → [{midi, at, len}], checking the bar is exactly 16 steps. */
export function parseBar(bar, where = '') {
  const out = [];
  let at = 0;
  for (const tok of bar.trim().split(/\s+/)) {
    if (tok.startsWith('.')) { at += tok.length > 1 ? Number(tok.slice(1)) : 1; continue; }
    const [n, l] = tok.split('/');
    const len = l ? Number(l) : 1;
    out.push({ midi: noteToMidi(n), at, len });
    at += len;
  }
  if (at !== 16) throw new Error(`bar ${where} has ${at} steps: "${bar}"`);
  return out;
}

// ------------------------------------------------------------------ styles

// bass: [interval from chord root (or 'third'/'fifth'), length] per bar
const BASS = {
  long: [[0, 16]],
  half: [[0, 8], [0, 8]],
  pulse8: Array.from({ length: 8 }, () => [0, 2]),
  octave: Array.from({ length: 8 }, (_, i) => [i % 2 ? 12 : 0, 2]),
  rootfifth: [[0, 3], [null, 1], [0, 2], ['fifth', 2], [null, 2], [0, 2], ['fifth', 2], [12, 2]],
  walk: [[0, 4], ['third', 4], ['fifth', 4], [12, 4]],
  gallop: [[0, 2], [0, 1], [0, 1], [0, 2], [0, 1], [0, 1], [0, 2], [0, 1], [0, 1], [12, 2], [0, 2]]
};

// drums: 16 characters, k kick, s snare, h hat, o open hat, x kick+hat,
// y snare+hat, z kick+snare
const DRUMS = {
  none: '................',
  half: 'k...h...s...h...',
  light: 'k...h.h.s...h.h.',
  rock: 'k.h.s.h.kkh.s.h.',
  drive: 'khhhshhhkhkhshho',
  techno: 'k.h.z.h.k.h.z.ho',
  breaks: 'k.h.s.hkk.h.s.h.',
  boss: 'kkh.skh.kkh.skhs'
};
const DRUM_CODES = { k: ['k'], s: ['s'], h: ['h'], o: ['o'], x: ['k', 'h'], y: ['s', 'h'], z: ['k', 's'] };

// chord voicing near the middle of the keyboard (root between G3 and F#4)
function voicing(chord) {
  let base = 55 + ((chord.root - 7 + 12) % 12);
  return chord.intervals.map((i) => base + i);
}

// ------------------------------------------------------------------- songs

const SONGS = {
  // Title theme — A minor, heroic and a little uneasy.
  title: {
    bpm: 96, mode: 'minor', rootNote: 'A3',
    lead: { wave: 25, vol: 0.085, vib: true },
    bass: 'half', arp: 'broken', drums: 'half',
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E'],
    melody: [
      'E5/4 A4/2 B4/2 C5/4 B4/2 A4/2',
      'F5/6 E5/2 C5/4 A4/4',
      'G4/2 C5/2 E5/4 D5/2 C5/2 E5/4',
      'D5/8 B4/4 G4/4',
      'E5/4 A5/4 G5/2 E5/2 C5/4',
      'F5/2 E5/2 D5/2 C5/2 A4/4 C5/4',
      'B4/4 D5/4 G5/4 F5/2 D5/2',
      'E5/12 G#4/4'
    ]
  },

  // Alpha — Il Risveglio: A minor, the adventure begins.
  alpha: {
    bpm: 112, mode: 'minor', rootNote: 'A3',
    lead: { wave: 25, vol: 0.08, vib: true },
    bass: 'octave', arp: 'fast', drums: 'rock',
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'E'],
    melody: [
      'A4/2 C5/2 E5/2 A5/2 G5/2 E5/2 C5/2 E5/2',
      'F5/4 E5/2 D5/2 C5/4 A4/4',
      'G4/2 C5/2 E5/2 G5/2 F5/2 E5/2 D5/2 C5/2',
      'D5/6 B4/2 G4/8',
      'A4/2 C5/2 E5/2 A5/2 B5/2 A5/2 G5/2 E5/2',
      'F5/2 A5/2 G5/2 F5/2 E5/4 C5/4',
      'D5/4 F5/4 A5/4 G5/2 F5/2',
      'E5/8 D5/2 C5/2 B4/4'
    ]
  },

  // Beta — Le Isole Fluttuanti: B major, floating and bright.
  beta: {
    bpm: 118, mode: 'major', rootNote: 'B3',
    lead: { wave: 12, vol: 0.085, vib: true },
    bass: 'rootfifth', arp: 'fast', drums: 'light',
    chords: ['B', 'G#m', 'E', 'F#', 'B', 'D#m', 'E', 'F#'],
    melody: [
      'F#5/4 D#5/2 B4/2 C#5/4 D#5/4',
      'B4/6 G#4/2 D#5/8',
      'E5/2 F#5/2 G#5/4 F#5/2 E5/2 D#5/4',
      'C#5/8 A#4/4 F#4/4',
      'F#5/2 G#5/2 A#5/2 B5/2 A#5/4 F#5/4',
      'D#5/4 F#5/4 A#5/4 G#5/2 F#5/2',
      'G#5/4 F#5/2 E5/2 D#5/2 E5/2 F#5/4',
      'F#5/8 E5/2 D#5/2 C#5/4'
    ]
  },

  // Gamma — Il Guanto di Sfida: G minor, fast and driving.
  gamma: {
    bpm: 132, mode: 'minor', rootNote: 'G3',
    lead: { wave: 50, vol: 0.07, vib: false },
    bass: 'gallop', arp: 'none', drums: 'drive',
    chords: ['Gm', 'Eb', 'F', 'D', 'Gm', 'Eb', 'Cm', 'D'],
    melody: [
      'G4/2 G4/1 .1 Bb4/2 D5/2 G5/4 F5/2 D5/2',
      'Eb5/4 D5/2 C5/2 Bb4/4 G4/4',
      'F4/2 A4/2 C5/2 F5/2 Eb5/2 D5/2 C5/2 A4/2',
      'D5/4 F#5/4 A5/4 F#5/4',
      'G5/2 F5/2 D5/2 Bb4/2 G4/2 Bb4/2 D5/2 G5/2',
      'Eb5/2 G5/2 Bb5/4 A5/2 G5/2 F5/4',
      'Eb5/4 C5/4 G4/2 C5/2 Eb5/4',
      'D5/6 C5/2 Bb4/2 A4/2 F#4/4'
    ]
  },

  // Delta — Precisione Assoluta: C minor, a precise techno grid.
  delta: {
    bpm: 126, mode: 'minor', rootNote: 'C4',
    lead: { wave: 25, vol: 0.075, vib: false, gate: 0.6 },
    bass: 'pulse8', arp: 'broken', drums: 'techno',
    chords: ['Cm', 'Ab', 'Bb', 'G', 'Cm', 'Ab', 'Fm', 'G'],
    melody: [
      'C5/1 .1 G4/1 .1 C5/1 .1 Eb5/2 D5/1 .1 C5/1 .1 G4/2 Bb4/2',
      'Ab4/1 .1 Eb4/1 .1 Ab4/1 .1 C5/2 Bb4/1 .1 Ab4/1 .1 G4/4',
      'Bb4/1 .1 F4/1 .1 Bb4/1 .1 D5/2 C5/1 .1 Bb4/1 .1 F5/4',
      'G5/4 F5/2 Eb5/2 D5/4 B4/4',
      'C5/1 .1 G5/1 .1 C5/1 .1 Eb5/2 G5/1 .1 Eb5/1 .1 C5/2 D5/2',
      'Eb5/2 C5/2 Ab4/4 C5/2 Eb5/2 Ab5/4',
      'F5/2 Eb5/2 C5/2 Ab4/2 F4/4 Ab4/4',
      'G4/2 B4/2 D5/2 F5/2 G5/8'
    ]
  },

  // Epsilon — La Cascata Digitale: F major, flowing like water.
  epsilon: {
    bpm: 110, mode: 'major', rootNote: 'F3',
    lead: { wave: 12, vol: 0.085, vib: true },
    bass: 'walk', arp: 'broken', drums: 'breaks',
    chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Am', 'Bb', 'C'],
    melody: [
      'A4/2 C5/2 F5/4 E5/2 C5/2 A4/4',
      'D5/4 F5/4 A5/6 G5/2',
      'F5/2 D5/2 Bb4/4 C5/2 D5/2 F5/4',
      'E5/8 G5/4 E5/4',
      'C6/4 A5/2 F5/2 G5/2 A5/2 C6/4',
      'A5/6 G5/2 E5/4 C5/4',
      'D5/2 F5/2 Bb5/4 A5/2 G5/2 F5/4',
      'G5/8 E5/4 C5/4'
    ]
  },

  // Zeta — Il Labirinto Neurale: G# minor, mysterious.
  zeta: {
    bpm: 104, mode: 'minor', rootNote: 'G#3',
    lead: { wave: 12, vol: 0.085, vib: true },
    bass: 'long', arp: 'fast', drums: 'half',
    chords: ['G#m', 'E', 'B', 'D#', 'G#m', 'C#m', 'E', 'D#'],
    melody: [
      'G#4/4 B4/4 D#5/6 E5/2',
      'D#5/2 B4/2 G#4/4 E5/8',
      'D#5/4 F#5/4 B5/4 A#5/2 F#5/2',
      'G5/8 D#5/4 A#4/4',
      'G#5/4 F#5/2 D#5/2 B4/4 D#5/4',
      'C#5/4 E5/4 G#5/6 F#5/2',
      'E5/2 F#5/2 G#5/2 B5/2 A#5/4 G#5/4',
      'G5/12 D#5/4'
    ]
  },

  // Eta — L'Ultima Soglia: F# minor, majestic.
  eta: {
    bpm: 116, mode: 'minor', rootNote: 'F#3',
    lead: { wave: 25, vol: 0.08, vib: true },
    bass: 'rootfifth', arp: 'broken', drums: 'rock',
    chords: ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'Bm', 'C#'],
    melody: [
      'C#5/4 F#5/4 E5/2 C#5/2 A4/4',
      'D5/6 F#5/2 A5/8',
      'A5/4 G#5/2 E5/2 C#5/4 E5/4',
      'B4/8 G#4/4 B4/4',
      'F#5/2 G#5/2 A5/4 G#5/2 F#5/2 C#5/4',
      'D5/4 A4/4 F#5/4 E5/2 D5/2',
      'B4/2 D5/2 F#5/4 B5/4 A5/2 F#5/2',
      'G#5/4 F5/4 C#5/8'
    ]
  },

  // Omega — Lo Scontro Finale: Bb minor, the last push.
  omega: {
    bpm: 140, mode: 'minor', rootNote: 'A#3',
    lead: { wave: 50, vol: 0.07, vib: false },
    bass: 'pulse8', arp: 'fast', drums: 'drive',
    chords: ['Bbm', 'Gb', 'Ab', 'F', 'Bbm', 'Gb', 'Ebm', 'F'],
    melody: [
      'Bb4/2 Db5/2 F5/2 Bb5/2 Ab5/2 F5/2 Db5/2 F5/2',
      'Gb5/4 F5/2 Eb5/2 Db5/4 Bb4/4',
      'Ab4/2 C5/2 Eb5/2 Ab5/2 Gb5/2 F5/2 Eb5/2 C5/2',
      'F5/4 A5/4 C6/4 A5/4',
      'Bb5/2 Ab5/2 F5/2 Db5/2 Bb4/2 Db5/2 F5/2 Bb5/2',
      'Db6/4 Bb5/2 Gb5/2 Db5/4 Gb5/4',
      'Eb5/2 Gb5/2 Bb5/4 Ab5/2 Gb5/2 Eb5/4',
      'F5/6 E5/2 F5/4 C5/4'
    ]
  },

  // Boss — written in A minor, transposed to the key of the dimension the
  // fight happens in; its tempo rises with every phase of the fight.
  boss: {
    bpm: 150, mode: 'minor', rootNote: 'A3',
    lead: { wave: 50, vol: 0.07, vib: false, gate: 0.8 },
    bass: 'pulse8', arp: 'none', drums: 'boss',
    chords: ['Am', 'Am', 'F', 'E', 'Am', 'Am', 'Dm', 'E'],
    melody: [
      'A4/1 A4/1 C5/2 A4/1 A4/1 D5/2 A4/1 A4/1 E5/2 D#5/2 D5/2',
      'C5/2 A4/2 E5/4 F5/2 E5/2 C5/4',
      'F5/2 E5/2 C5/2 A4/2 F4/4 A4/4',
      'G#4/4 B4/4 E5/4 G#5/4',
      'A4/1 A4/1 C5/2 A4/1 A4/1 D5/2 A4/1 A4/1 E5/2 D#5/2 D5/2',
      'E5/2 G5/2 A5/4 G5/2 E5/2 D5/4',
      'F5/4 D5/4 A4/4 F5/4',
      'E5/8 G#5/4 B5/4'
    ]
  }
};

/** Dimension (1-8, 0 = tutorial) → song name. */
export const DIMENSION_SONG = ['alpha', 'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'omega'];

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** Turns a song into per-step event lists the engine can play directly.
 * The loop plays the written 8 bars twice: the second pass switches the lead
 * to a thinner pulse, adds the classic handheld "echo" (the melody repeated
 * three sixteenths later, softer) and ends on a snare fill — twice the loop
 * length before anything repeats exactly. */
export function compileSong(name, transpose = 0) {
  const src = SONGS[name];
  if (!src) throw new Error(`unknown song ${name}`);
  const bars = src.chords.length;
  if (src.melody.length !== bars) throw new Error(`${name}: ${src.melody.length} melody bars for ${bars} chords`);
  const passLen = bars * 16;
  const length = passLen * 2;
  const steps = Array.from({ length }, () => []);
  const T = (m) => m + transpose;
  const THIN = { 50: 25, 25: 12, 12: 25 };

  for (let pass = 0; pass < 2; pass++) {
    src.chords.forEach((sym, bar) => {
      const chord = parseChord(sym);
      const base = pass * passLen + bar * 16;
      const wave = pass ? THIN[src.lead.wave] : src.lead.wave;

      // lead (+ echo on the second pass)
      for (const n of parseBar(src.melody[bar], `${name}#${bar + 1}`)) {
        const ev = {
          ch: 'lead', wave, freq: hz(T(n.midi)), len: n.len,
          vol: src.lead.vol, vib: src.lead.vib, gate: src.lead.gate,
          env: { attack: 0.004, decay: 0.12, sustain: 0.7, release: 0.06 }
        };
        steps[base + n.at].push(ev);
        if (pass) {
          const at = (base + n.at + 3) % length;
          steps[at].push({ ...ev, vol: ev.vol * 0.38, vib: false, len: Math.min(n.len, 4) });
        }
      }

      // bass (wave channel, octave 2)
      const third = chord.intervals[1], fifth = chord.intervals[2];
      let at = 0;
      for (const [iv, len] of BASS[src.bass] || BASS.half) {
        if (iv !== null) {
          const off = iv === 'third' ? third : iv === 'fifth' ? fifth : iv;
          steps[base + at].push({
            ch: 'bass', wave: 'tri', freq: hz(T(36 + chord.root + off)), len,
            vol: 0.16, gate: 0.85, env: { attack: 0.003, decay: 0.1, sustain: 0.8, release: 0.03 }
          });
        }
        at += len;
      }

      // chords
      const voice = voicing(chord).map((m) => hz(T(m)));
      if (src.arp === 'fast') {
        steps[base].push({ ch: 'arp', wave: 12, freqs: voice, len: 8, mode: 'fast', vol: 0.035 });
        steps[base + 8].push({ ch: 'arp', wave: 12, freqs: voice, len: 8, mode: 'fast', vol: 0.03 });
      } else if (src.arp === 'broken') {
        const up = [...voice, voice[0] * 2];
        const pattern = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 2, 1, 0, 1, 2, 3].map((i) => up[i % up.length]);
        steps[base].push({ ch: 'arp', wave: 12, freqs: pattern, len: 16, mode: 'broken', vol: 0.032 });
      }

      // drums, with a snare fill closing the second pass
      let pat = DRUMS[src.drums] || DRUMS.none;
      if (pass && bar === bars - 1 && src.drums !== 'none') pat = `${pat.slice(0, 12)}ssss`;
      for (let i = 0; i < 16; i++) {
        for (const kind of DRUM_CODES[pat[i]] || []) steps[base + i].push({ ch: 'drum', kind, vol: 0.09 });
      }
    });
  }

  return {
    name: transpose ? `${name}@${transpose}` : name,
    bpm: src.bpm,
    length,
    steps,
    mode: src.mode,
    root: hz(noteToMidi(src.rootNote) + transpose)
  };
}

export const SONG_NAMES = Object.keys(SONGS);
export { SONGS };
