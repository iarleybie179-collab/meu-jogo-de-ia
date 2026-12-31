// Original Dark Medieval Orchestral & Tribal Menu Theme Composer for DYNASTY OF SHADOWS
// Renders a 24-bar (92.9s @ 62 BPM) stereo 44.1kHz composition in D Minor / Phrygian-Dorian
// featuring Karplus-Strong medieval lute, bowed cello & dark violins, breathy ancient flute,
// wordless cathedral choir formants, deep tribal taiko & ritual frame drums, and circularly-wrapped
// gothic stone cathedral stereo reverb for a sample-accurate gapless loop.

import fs from 'node:fs';
import path from 'node:path';

const SR = 44100;
const BPM = 62;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const NUM_BARS = 24;
const LOOP_SEC = NUM_BARS * BAR;
const LOOP_SAMPLES = Math.round(LOOP_SEC * SR);
const TAIL_SEC = 7.0;
const TOTAL_SAMPLES = LOOP_SAMPLES + Math.round(TAIL_SEC * SR);

const dryL = new Float32Array(TOTAL_SAMPLES);
const dryR = new Float32Array(TOTAL_SAMPLES);
const verbSendL = new Float32Array(TOTAL_SAMPLES);
const verbSendR = new Float32Array(TOTAL_SAMPLES);

// Deterministic PRNG so every render is clean & reproducible
let rngState = 0x5f3759df;
function rand() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}
function randSigned() {
  return rand() * 2 - 1;
}

function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// MIDI helpers (D3 = 50, A3 = 57, D4 = 62)
const N = {
  D1: 26, F1: 29, G1: 31, A1: 33, Bb1: 34, C2: 36,
  D2: 38, E2: 40, F2: 41, G2: 43, A2: 45, Bb2: 46, C3: 48,
  D3: 50, Eb3: 51, E3: 52, F3: 53, G3: 55, A3: 57, Bb3: 58, C4: 60, Cs4: 61,
  D4: 62, Eb4: 63, E4: 64, F4: 65, G4: 67, A4: 69, Bb4: 70, C5: 72, Cs5: 73,
  D5: 74, E5: 76, F5: 77, G5: 79, A5: 81,
};

function addSampleStereo(idx, lVal, rVal, verbAmt = 0.45) {
  if (idx < 0 || idx >= TOTAL_SAMPLES) return;
  dryL[idx] += lVal;
  dryR[idx] += rVal;
  verbSendL[idx] += lVal * verbAmt;
  verbSendR[idx] += rVal * verbAmt;
}

function panGains(pan) {
  // pan in [-1, 1], equal-power
  const p = (Math.max(-1, Math.min(1, pan)) + 1) * 0.25 * Math.PI;
  return [Math.cos(p), Math.sin(p)];
}

/**
 * Karplus-Strong medieval gut-string lute with warm wooden body filter
 */
function playLute(startSec, midi, durSec, amp = 0.22, pan = -0.22) {
  const startIdx = Math.round(startSec * SR);
  const len = Math.round((durSec + 1.4) * SR);
  const freq = midiToHz(midi);
  const period = SR / freq;
  const delayLen = Math.max(4, Math.floor(period));
  const frac = period - delayLen;
  const buf = new Float32Array(delayLen);

  // Soft thumb-plucked initial excitation
  let lpEx = 0;
  for (let i = 0; i < delayLen; i++) {
    const raw = randSigned() * Math.sin((i / delayLen) * Math.PI);
    lpEx = lpEx * 0.55 + raw * 0.45;
    buf[i] = lpEx;
  }

  const [gL, gR] = panGains(pan);
  const decay = 0.9962 - Math.min(0.0025, (freq - 140) * 0.000004);
  let ptr = 0;
  let prevSample = 0;
  let body1 = 0;
  let body2 = 0;

  for (let i = 0; i < len; i++) {
    const nextPtr = (ptr + 1) % delayLen;
    // Fractional delay + gentle string damping lowpass
    const rawOut = buf[ptr] * (1 - frac) + buf[nextPtr] * frac;
    const damped = (rawOut * 0.62 + prevSample * 0.38) * decay;
    buf[ptr] = damped;
    prevSample = rawOut;
    ptr = nextPtr;

    // Subtle wooden lute body warmth (190Hz & 420Hz gentle resonance)
    body1 = body1 * 0.96 + damped * 0.04;
    body2 = body2 * 0.90 + damped * 0.10;
    const out = damped * 0.72 + body1 * 0.22 + body2 * 0.14;

    const env =
      Math.min(1, i / (0.004 * SR)) *
      (i > durSec * SR ? Math.exp(-(i - durSec * SR) / (0.28 * SR)) : 1);
    const val = out * amp * env;
    addSampleStereo(startIdx + i, val * gL, val * gR, 0.48);
  }
}

/**
 * Bowed Cello / Viola / Dark Violin Section with delayed vibrato, multi-bow detune & warm body formants
 */
function playString(
  startSec,
  midi,
  durSec,
  amp = 0.18,
  pan = 0.0,
  options = {}
) {
  const {
    attackSec = 0.28,
    releaseSec = 0.55,
    brightness = 0.55,
    voices = 3,
    vibratoDepth = 0.0048,
    vibratoRate = 5.1,
    verb = 0.58,
  } = options;

  const startIdx = Math.round(startSec * SR);
  const totalSec = durSec + releaseSec;
  const len = Math.round(totalSec * SR);
  const baseFreq = midiToHz(midi);
  const [gL, gR] = panGains(pan);

  const detunes =
    voices === 1
      ? [1.0]
      : voices === 2
        ? [0.9978, 1.0022]
        : [0.9964, 1.0, 1.0036];
  const phases = detunes.map(() => rand());
  const vibPhase = rand() * Math.PI * 2;

  // 2-pole warm string lowpass state
  let lp1 = 0;
  let lp2 = 0;
  let rosinLp = 0;
  const cutoff = Math.min(0.45, (420 + baseFreq * (1.8 + brightness * 3.4)) / SR);
  const alpha = Math.min(0.7, 2 * Math.PI * cutoff);

  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const atk = Math.min(1, t / attackSec);
    const atkSmooth = atk * atk * (3 - 2 * atk);
    const rel =
      t <= durSec
        ? 1
        : Math.max(0, 1 - (t - durSec) / releaseSec);
    const relSmooth = rel * rel;
    const env = atkSmooth * relSmooth;

    const vibFade = Math.min(1, Math.max(0, (t - 0.18) / 0.45));
    const vib = Math.sin(t * Math.PI * 2 * vibratoRate + vibPhase) * vibratoDepth * vibFade;

    let sum = 0;
    for (let v = 0; v < detunes.length; v++) {
      const f = baseFreq * detunes[v] * (1 + vib);
      phases[v] = (phases[v] + f / SR) % 1;
      // Warm soft-edged sawtooth + fundamental body reinforcement
      const saw = phases[v] * 2 - 1;
      const fund = Math.sin(phases[v] * Math.PI * 2);
      sum += saw * 0.58 + fund * 0.42;
    }
    sum /= detunes.length;

    // Gentle bow rosin air texture on attack
    rosinLp = rosinLp * 0.85 + randSigned() * 0.15;
    const raw = sum + rosinLp * 0.045 * Math.min(1, t / 0.15);

    lp1 += alpha * (raw - lp1);
    lp2 += alpha * (lp1 - lp2);

    const val = lp2 * amp * env;
    addSampleStereo(startIdx + i, val * gL, val * gR, verb);
  }
}

/**
 * Ancient Breathy Wooden Flute / Duduk with gentle pitch scoop & breathy onset
 */
function playAncientFlute(startSec, midi, durSec, amp = 0.17, pan = 0.18) {
  const startIdx = Math.round(startSec * SR);
  const releaseSec = 0.35;
  const len = Math.round((durSec + releaseSec) * SR);
  const targetFreq = midiToHz(midi);
  const [gL, gR] = panGains(pan);

  let phase = rand();
  let airLp = 0;
  let airHp = 0;
  let prevRawAir = 0;

  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const atk = Math.min(1, t / 0.14);
    const rel = t <= durSec ? 1 : Math.max(0, 1 - (t - durSec) / releaseSec);
    const env = (atk * (2 - atk)) * (rel * rel);

    // Subtle medieval pitch scoop up from -30 cents on attack + expressive vibrato
    const scoop = Math.exp(-t / 0.085) * -0.018;
    const vibFade = Math.min(1, Math.max(0, (t - 0.15) / 0.35));
    const vib = Math.sin(t * Math.PI * 2 * 4.8) * 0.0055 * vibFade;
    const f = targetFreq * (1 + scoop + vib);

    phase = (phase + f / SR) % 1;
    const w = phase * Math.PI * 2;
    // Hollow woody odd+even harmonic blend
    const tone =
      Math.sin(w) * 0.72 +
      Math.sin(w * 2) * 0.18 +
      Math.sin(w * 3) * 0.10;

    // Breathy wooden air hiss (stronger at chiff onset)
    const rawNoise = randSigned();
    airHp = 0.88 * (airHp + rawNoise - prevRawAir);
    prevRawAir = rawNoise;
    airLp = airLp * 0.75 + airHp * 0.25;
    const airEnv = 0.065 + 0.12 * Math.exp(-t / 0.09);

    const val = (tone + airLp * airEnv) * amp * env;
    addSampleStereo(startIdx + i, val * gL, val * gR, 0.68);
  }
}

/**
 * Wordless Dark Cathedral Choir ("Oo" / "Ah") via 3-Formant Parallel Resonator Bank
 */
function playChoirPad(startSec, midi, durSec, amp = 0.14, pan = 0.0, vowel = 'oo') {
  const startIdx = Math.round(startSec * SR);
  const attackSec = 0.75;
  const releaseSec = 1.1;
  const len = Math.round((durSec + releaseSec) * SR);
  const baseFreq = midiToHz(midi);
  const [gL, gR] = panGains(pan);

  const detunes = [0.9945, 0.9982, 1.0018, 1.0055];
  const phases = detunes.map(() => rand());

  // Formant frequencies & bandwidths for distant dark "Oo" vs open dramatic "Ah"
  const formants =
    vowel === 'ah'
      ? [
          { f: 640, r: 0.978, g: 0.55 },
          { f: 1080, r: 0.972, g: 0.32 },
          { f: 2450, r: 0.968, g: 0.12 },
        ]
      : [
          { f: 310, r: 0.982, g: 0.65 },
          { f: 840, r: 0.976, g: 0.25 },
          { f: 2150, r: 0.970, g: 0.08 },
        ];

  const fState = formants.map((fm) => {
    const w = (2 * Math.PI * fm.f) / SR;
    return {
      a1: -2 * fm.r * Math.cos(w),
      a2: fm.r * fm.r,
      gain: (1 - fm.r) * fm.g,
      y1: 0,
      y2: 0,
    };
  });

  for (let i = 0; i < len; i++) {
    const t = i / SR;
    const atk = Math.min(1, t / attackSec);
    const rel = t <= durSec ? 1 : Math.max(0, 1 - (t - durSec) / releaseSec);
    const env = (atk * atk * (3 - 2 * atk)) * (rel * rel);

    const vib = Math.sin(t * Math.PI * 2 * 4.4) * 0.0038;
    let src = 0;
    for (let v = 0; v < detunes.length; v++) {
      const f = baseFreq * detunes[v] * (1 + vib);
      phases[v] = (phases[v] + f / SR) % 1;
      src += phases[v] * 2 - 1;
    }
    src = (src / detunes.length) * 0.75 + randSigned() * 0.04;

    let out = 0;
    for (let k = 0; k < fState.length; k++) {
      const st = fState[k];
      const y = src * st.gain - st.a1 * st.y1 - st.a2 * st.y2;
      st.y2 = st.y1;
      st.y1 = y;
      out += y;
    }

    const val = out * amp * env * 2.1;
    addSampleStereo(startIdx + i, val * gL, val * gR, 0.78);
  }
}

/**
 * Deep Tribal War Taiko & Ritual Frame Drum
 */
function playWarDrum(startSec, kind = 'taiko', amp = 0.45, pan = 0.0) {
  const startIdx = Math.round(startSec * SR);
  const [gL, gR] = panGains(pan);

  if (kind === 'taiko') {
    const len = Math.round(1.65 * SR);
    let ph1 = 0;
    let ph2 = 0;
    let beaterLp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const f1 = 44 + 78 * Math.exp(-t / 0.048);
      const f2 = f1 * 1.59;
      ph1 += (2 * Math.PI * f1) / SR;
      ph2 += (2 * Math.PI * f2) / SR;

      const bodyEnv = Math.min(1, t / 0.005) * Math.exp(-t / 0.42);
      const skin = Math.sin(ph1) * 0.84 + Math.sin(ph2) * 0.22 * Math.exp(-t / 0.14);

      beaterLp = beaterLp * 0.76 + randSigned() * 0.24;
      const thump = beaterLp * Math.exp(-t / 0.025) * 0.45;

      const val = Math.tanh((skin * bodyEnv + thump) * 1.35) * amp;
      addSampleStereo(startIdx + i, val * gL, val * gR, 0.42);
    }
  } else if (kind === 'frame') {
    const len = Math.round(0.65 * SR);
    let ph = 0;
    let snapLp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const f = 92 + 115 * Math.exp(-t / 0.022);
      ph += (2 * Math.PI * f) / SR;
      const env = Math.min(1, t / 0.003) * Math.exp(-t / 0.16);
      snapLp = snapLp * 0.55 + randSigned() * 0.45;
      const snap = snapLp * Math.exp(-t / 0.014) * 0.45;
      const val = Math.tanh((Math.sin(ph) * env + snap) * 1.2) * amp;
      addSampleStereo(startIdx + i, val * gL, val * gR, 0.36);
    }
  } else {
    // Ritual dark shaker
    const len = Math.round(0.11 * SR);
    let hp = 0;
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const t = i / SR;
      const n = randSigned();
      hp = 0.78 * (hp + n - prev);
      prev = n;
      const env = Math.sin((i / len) * Math.PI);
      const val = hp * env * amp;
      addSampleStereo(startIdx + i, val * gL, val * gR, 0.25);
    }
  }
}

// ============================================================================
// COMPOSE THE 24-BAR ORIGINAL PIECE: "Vigil of the Fallen Crown"
// ============================================================================
function compose() {
  // Subtle continuous D2 medieval root drone bed across the whole piece (smoothly looped!)
  playString(0, N.D2, BAR * 8, 0.13, -0.08, { attackSec: 1.6, releaseSec: 1.2, brightness: 0.28, voices: 2, verb: 0.7 });
  playString(BAR * 7.8, N.D2, BAR * 8.4, 0.15, 0.08, { attackSec: 1.4, releaseSec: 1.2, brightness: 0.35, voices: 3, verb: 0.7 });
  playString(BAR * 16.0, N.D2, BAR * 8.0, 0.13, 0.0, { attackSec: 1.2, releaseSec: 1.5, brightness: 0.30, voices: 2, verb: 0.7 });

  // --- SECTION I (Bars 1-4): Mysterious Lute & Cello Drone Intro ---
  const introBars = [
    [N.D3, N.A3, N.D4, N.F4, N.E4, N.D4, N.A3, N.F3],
    [N.Bb2, N.F3, N.Bb3, N.D4, N.C4, N.Bb3, N.A3, N.F3],
    [N.G2, N.D3, N.G3, N.Bb3, N.A3, N.G3, N.F3, N.E3],
    [N.A2, N.E3, N.A3, N.Cs4, N.E4, N.Cs4, N.A3, N.E3],
  ];
  for (let b = 0; b < 4; b++) {
    const t0 = b * BAR;
    for (let s = 0; s < 8; s++) {
      playLute(t0 + s * (BEAT * 0.5), introBars[b][s], BEAT * 1.1, 0.18 + (s === 0 ? 0.04 : 0), -0.25);
    }
  }
  // Low mourning cello fifths entering Bar 2 & 4
  playString(BAR * 1.0, N.A2, BAR * 2.0, 0.11, 0.18, { attackSec: 0.8, releaseSec: 0.9, brightness: 0.32, voices: 2 });
  playString(BAR * 3.0, N.E3, BAR * 1.0, 0.10, 0.15, { attackSec: 0.5, releaseSec: 0.8, brightness: 0.34, voices: 2 });

  // --- SECTION II (Bars 5-12): Dark Medieval Theme & Gradual Tribal Drums ---
  // Lute continues steady medieval accompaniment pattern
  const sec2Chords = [
    [N.D3, N.A3, N.D4, N.F4, N.E4, N.D4, N.A3, N.F3], // Bar 5: Dm
    [N.Bb2, N.F3, N.Bb3, N.D4, N.C4, N.A3, N.F3, N.D3], // Bar 6: Bb
    [N.G2, N.D3, N.G3, N.Bb3, N.A3, N.G3, N.F3, N.D3], // Bar 7: Gm
    [N.A2, N.E3, N.A3, N.E4, N.Cs4, N.A3, N.E3, N.A2], // Bar 8: A
    [N.D3, N.A3, N.F4, N.D4, N.E4, N.D4, N.A3, N.F3], // Bar 9: Dm
    [N.C3, N.G3, N.C4, N.E4, N.D4, N.C4, N.G3, N.E3], // Bar 10: C
    [N.Bb2, N.F3, N.Bb3, N.D4, N.Eb4, N.D4, N.Bb3, N.F3], // Bar 11: Bb/Phrygian color
    [N.A2, N.E3, N.A3, N.D4, N.Cs4, N.A3, N.E3, N.A2], // Bar 12: Asus4->A
  ];
  for (let b = 0; b < 8; b++) {
    const t0 = (4 + b) * BAR;
    for (let s = 0; s < 8; s++) {
      playLute(t0 + s * (BEAT * 0.5), sec2Chords[b][s], BEAT * 0.95, 0.15, -0.28);
    }
  }

  // Solo Cello plays the haunting main medieval motif (Bars 5-8)
  const celloMelody1 = [
    [4.0, N.D3, 1.5], [4.375, N.A3, 1.5], [4.75, N.Bb3, 1.0],
    [5.0, N.A3, 1.5], [5.375, N.G3, 1.0], [5.625, N.F3, 1.5],
    [6.0, N.G3, 1.5], [6.375, N.F3, 1.0], [6.625, N.Eb3, 1.5],
    [7.0, N.E3, 1.5], [7.375, N.A3, 1.5], [7.75, N.Cs4, 1.0],
  ];
  for (const [barPos, midi, beats] of celloMelody1) {
    playString(barPos * BAR, midi, beats * BEAT, 0.21, 0.16, {
      attackSec: 0.22,
      releaseSec: 0.42,
      brightness: 0.62,
      voices: 2,
      vibratoDepth: 0.0055,
    });
  }

  // Ancient Wooden Flute echoes & expands the melody (Bars 9-12) over dark choir "Oo"
  const fluteMelody2 = [
    [8.0, N.D4, 1.5], [8.375, N.A4, 1.5], [8.75, N.Bb4, 1.0],
    [9.0, N.C5, 1.5], [9.375, N.Bb4, 1.0], [9.625, N.A4, 1.5],
    [10.0, N.G4, 1.5], [10.375, N.F4, 1.0], [10.625, N.Eb4, 1.5],
    [11.0, N.E4, 1.75], [11.5, N.A4, 1.5], [11.875, N.Cs5, 0.6],
  ];
  for (const [barPos, midi, beats] of fluteMelody2) {
    playAncientFlute(barPos * BAR, midi, beats * BEAT, 0.16, 0.22);
  }

  // Distant wordless choir enters gently on Bar 7 & grows through Bar 12
  playChoirPad(BAR * 6.0, N.D3, BAR * 2.0, 0.11, -0.15, 'oo');
  playChoirPad(BAR * 6.0, N.A3, BAR * 2.0, 0.09, 0.15, 'oo');
  playChoirPad(BAR * 8.0, N.D4, BAR * 2.0, 0.12, -0.18, 'oo');
  playChoirPad(BAR * 8.0, N.F4, BAR * 2.0, 0.09, 0.18, 'oo');
  playChoirPad(BAR * 10.0, N.Bb3, BAR * 1.0, 0.12, -0.15, 'oo');
  playChoirPad(BAR * 11.0, N.A3, BAR * 1.0, 0.13, 0.15, 'ah');

  // Gradual tribal war drums entering Bars 5-12
  for (let b = 4; b < 12; b++) {
    const t0 = b * BAR;
    const grow = (b - 3) / 8; // swells gently from 0.12 -> 1.0
    playWarDrum(t0, 'taiko', 0.18 + grow * 0.24, 0.0);
    if (b >= 6) {
      playWarDrum(t0 + BEAT * 2.5, 'taiko', 0.12 + grow * 0.18, -0.1);
    }
    if (b >= 8) {
      playWarDrum(t0 + BEAT * 1.5, 'frame', 0.13 + grow * 0.10, 0.28);
      playWarDrum(t0 + BEAT * 3.0, 'frame', 0.15 + grow * 0.12, -0.28);
      playWarDrum(t0 + BEAT * 3.5, 'frame', 0.10 + grow * 0.10, 0.22);
      for (let sh = 0; sh < 8; sh++) {
        playWarDrum(t0 + sh * BEAT * 0.5, 'shaker', (sh % 2 === 0 ? 0.04 : 0.025) * grow, sh % 2 === 0 ? 0.35 : -0.35);
      }
    }
  }

  // --- SECTION III (Bars 13-20): Full Epic Dark Orchestration, Soaring Strings, Choir & Tribal Drums ---
  const epicProg = [
    { bass: N.D1, cello: N.D2, mid: N.A3, hi: N.F4, melody: [[0, N.D5, 1.5], [1.5, N.F5, 1.0], [2.5, N.E5, 1.5]] },
    { bass: N.Bb1, cello: N.Bb2, mid: N.F3, hi: N.D4, melody: [[0, N.D5, 1.5], [1.5, N.C5, 1.0], [2.5, N.Bb4, 1.5]] },
    { bass: N.G1, cello: N.G2, mid: N.D3, hi: N.Bb3, melody: [[0, N.G4, 1.5], [1.5, N.A4, 1.0], [2.5, N.Bb4, 1.5]] },
    { bass: N.A1, cello: N.A2, mid: N.E3, hi: N.Cs4, melody: [[0, N.A4, 2.0], [2.0, N.E4, 1.0], [3.0, N.A4, 1.0]] },
    { bass: N.D1, cello: N.D2, mid: N.F3, hi: N.A4, melody: [[0, N.D5, 1.5], [1.5, N.G5, 1.0], [2.5, N.F5, 1.5]] },
    { bass: N.C2, cello: N.C3, mid: N.G3, hi: N.E4, melody: [[0, N.E5, 1.5], [1.5, N.D5, 1.0], [2.5, N.C5, 1.5]] },
    { bass: N.Bb1, cello: N.Bb2, mid: N.F3, hi: N.D4, melody: [[0, N.Bb4, 1.5], [1.5, N.Eb5, 1.0], [2.5, N.D5, 1.5]] },
    { bass: N.A1, cello: N.A2, mid: N.E3, hi: N.Cs4, melody: [[0, N.Cs5, 2.25], [2.25, N.A4, 1.75]] },
  ];

  for (let b = 0; b < 8; b++) {
    const barIdx = 12 + b;
    const t0 = barIdx * BAR;
    const ch = epicProg[b];

    // Deep contrabass + cello chord foundation
    playString(t0, ch.bass, BAR * 0.98, 0.18, 0.0, { attackSec: 0.25, releaseSec: 0.65, brightness: 0.35, voices: 2, verb: 0.55 });
    playString(t0, ch.cello, BAR * 0.98, 0.16, -0.18, { attackSec: 0.25, releaseSec: 0.65, brightness: 0.50, voices: 3, verb: 0.6 });
    playString(t0, ch.mid, BAR * 0.98, 0.14, 0.18, { attackSec: 0.32, releaseSec: 0.65, brightness: 0.58, voices: 3, verb: 0.65 });

    // Rich 2-voice dramatic choir ("Ah" in peak bars 13-18, softening to "Oo" on 19-20)
    const vw = b < 6 ? 'ah' : 'oo';
    playChoirPad(t0, ch.mid, BAR * 0.94, 0.14, -0.25, vw);
    playChoirPad(t0, ch.hi, BAR * 0.94, 0.13, 0.25, vw);

    // Soaring tragic violins & octave cello melody
    for (const [beatOff, mNote, mBeats] of ch.melody) {
      playString(t0 + beatOff * BEAT, mNote, mBeats * BEAT, 0.17, 0.12, {
        attackSec: 0.18,
        releaseSec: 0.45,
        brightness: 0.72,
        voices: 3,
        vibratoDepth: 0.006,
      });
      playString(t0 + beatOff * BEAT, mNote - 12, mBeats * BEAT, 0.12, -0.14, {
        attackSec: 0.22,
        releaseSec: 0.45,
        brightness: 0.56,
        voices: 2,
      });
    }

    // Driving medieval lute broken chords underneath
    const lutePattern = [ch.cello + 12, ch.mid, ch.hi, ch.mid + 12, ch.hi, ch.mid, ch.cello + 12, ch.mid];
    for (let s = 0; s < 8; s++) {
      playLute(t0 + s * (BEAT * 0.5), lutePattern[s], BEAT * 0.85, 0.13, -0.34);
    }

    // Full tribal war percussion cadence
    playWarDrum(t0, 'taiko', 0.46, 0.0);
    playWarDrum(t0 + BEAT * 1.5, 'frame', 0.22, 0.32);
    playWarDrum(t0 + BEAT * 2.0, 'taiko', 0.38, -0.08);
    playWarDrum(t0 + BEAT * 2.75, 'frame', 0.20, -0.32);
    playWarDrum(t0 + BEAT * 3.25, 'taiko', 0.34, 0.12);
    playWarDrum(t0 + BEAT * 3.75, 'frame', 0.18, 0.26);
    for (let sh = 0; sh < 8; sh++) {
      playWarDrum(t0 + sh * BEAT * 0.5, 'shaker', sh % 2 === 0 ? 0.05 : 0.032, sh % 2 === 0 ? 0.38 : -0.38);
    }
  }

  // --- SECTION IV (Bars 21-24): Calm Reflection & Seamless Return to Bar 1 ---
  playChoirPad(BAR * 20.0, N.D3, BAR * 2.5, 0.11, -0.16, 'oo');
  playChoirPad(BAR * 20.0, N.A3, BAR * 2.5, 0.09, 0.16, 'oo');

  // Final flute & cello tender farewell
  playAncientFlute(BAR * 20.0, N.F4, BEAT * 2.0, 0.14, 0.20);
  playAncientFlute(BAR * 20.5, N.E4, BEAT * 2.0, 0.13, 0.20);
  playAncientFlute(BAR * 21.0, N.D4, BEAT * 4.5, 0.14, 0.18);

  playString(BAR * 21.5, N.A2, BAR * 2.3, 0.12, -0.12, { attackSec: 0.7, releaseSec: 1.0, brightness: 0.32, voices: 2 });

  // Soft receding heartbeats on taiko in Bars 21-22 only, then silence on drums for mystery intro loop
  playWarDrum(BAR * 20.0, 'taiko', 0.28, 0.0);
  playWarDrum(BAR * 21.0, 'taiko', 0.18, 0.0);

  const outroLute = [
    [N.D3, N.A3, N.D4, N.F4, N.E4, N.D4, N.A3, N.F3],
    [N.Bb2, N.F3, N.Bb3, N.D4, N.C4, N.A3, N.F3, N.D3],
    [N.G2, N.D3, N.G3, N.Bb3, N.A3, N.G3, N.F3, N.E3],
    [N.A2, N.E3, N.A3, N.D4, N.A3, N.E3, N.A2, N.E3],
  ];
  for (let b = 0; b < 4; b++) {
    const t0 = (20 + b) * BAR;
    const fadeAmp = 0.17 - b * 0.01;
    for (let s = 0; s < 8; s++) {
      playLute(t0 + s * (BEAT * 0.5), outroLute[b][s], BEAT * 1.15, fadeAmp, -0.25);
    }
  }
}

/**
 * Stereo Gothic Stone Cathedral Reverb (Schroeder/Moorer 6-Comb + 3-Allpass Stereo Network)
 */
function applyCathedralReverb() {
  const combDelaysL = [1557, 1617, 1491, 1422, 1277, 1356];
  const combDelaysR = [1580, 1640, 1514, 1445, 1300, 1379];
  const combFeedback = 0.84;
  const damp = 0.34;

  const combsL = combDelaysL.map((d) => ({ buf: new Float32Array(d), idx: 0, filter: 0 }));
  const combsR = combDelaysR.map((d) => ({ buf: new Float32Array(d), idx: 0, filter: 0 }));

  const apDelaysL = [556, 441, 341];
  const apDelaysR = [579, 464, 364];
  const apsL = apDelaysL.map((d) => ({ buf: new Float32Array(d), idx: 0 }));
  const apsR = apDelaysR.map((d) => ({ buf: new Float32Array(d), idx: 0 }));

  const wetL = new Float32Array(TOTAL_SAMPLES);
  const wetR = new Float32Array(TOTAL_SAMPLES);

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const inL = verbSendL[i];
    const inR = verbSendR[i];
    let accL = 0;
    let accR = 0;

    for (let c = 0; c < combsL.length; c++) {
      const cb = combsL[c];
      const out = cb.buf[cb.idx];
      cb.filter = out * (1 - damp) + cb.filter * damp;
      cb.buf[cb.idx] = inL + cb.filter * combFeedback;
      cb.idx = (cb.idx + 1) % cb.buf.length;
      accL += out;
    }

    for (let c = 0; c < combsR.length; c++) {
      const cb = combsR[c];
      const out = cb.buf[cb.idx];
      cb.filter = out * (1 - damp) + cb.filter * damp;
      cb.buf[cb.idx] = inR + cb.filter * combFeedback;
      cb.idx = (cb.idx + 1) % cb.buf.length;
      accR += out;
    }

    let yL = accL * 0.16;
    let yR = accR * 0.16;

    for (let a = 0; a < apsL.length; a++) {
      const ap = apsL[a];
      const bufOut = ap.buf[ap.idx];
      const vOut = -yL + bufOut;
      ap.buf[ap.idx] = yL + bufOut * 0.5;
      ap.idx = (ap.idx + 1) % ap.buf.length;
      yL = vOut;
    }

    for (let a = 0; a < apsR.length; a++) {
      const ap = apsR[a];
      const bufOut = ap.buf[ap.idx];
      const vOut = -yR + bufOut;
      ap.buf[ap.idx] = yR + bufOut * 0.5;
      ap.idx = (ap.idx + 1) % ap.buf.length;
      yR = vOut;
    }

    wetL[i] = yL * 0.42 + yR * 0.12;
    wetR[i] = yR * 0.42 + yL * 0.12;
  }

  return { wetL, wetR };
}

function renderWav() {
  console.log(`Composing ${NUM_BARS} bars (${LOOP_SEC.toFixed(2)}s @ ${BPM} BPM)...`);
  compose();
  const { wetL, wetR } = applyCathedralReverb();

  // Circular overlap-add: mix reverb/release tail past LOOP_SAMPLES smoothly back into [0..TAIL]
  const loopL = new Float32Array(LOOP_SAMPLES);
  const loopR = new Float32Array(LOOP_SAMPLES);

  for (let i = 0; i < LOOP_SAMPLES; i++) {
    loopL[i] = dryL[i] + wetL[i];
    loopR[i] = dryR[i] + wetR[i];
  }
  const tailLen = TOTAL_SAMPLES - LOOP_SAMPLES;
  for (let i = 0; i < tailLen; i++) {
    const tailEnv = 1 - i / tailLen;
    loopL[i] += (dryL[LOOP_SAMPLES + i] + wetL[LOOP_SAMPLES + i]) * tailEnv;
    loopR[i] += (dryR[LOOP_SAMPLES + i] + wetR[LOOP_SAMPLES + i]) * tailEnv;
  }

  // Gentle soft-clipping mastering limiter & normalization to -1.5 dBFS
  let peak = 0;
  for (let i = 0; i < LOOP_SAMPLES; i++) {
    loopL[i] = Math.tanh(loopL[i] * 0.95);
    loopR[i] = Math.tanh(loopR[i] * 0.95);
    peak = Math.max(peak, Math.abs(loopL[i]), Math.abs(loopR[i]));
  }
  const norm = peak > 0 ? 0.84 / peak : 1;

  // Enforce sample-exact zero-seam continuity across loop boundary (blend last/first 64 samples)
  const seam = 64;
  for (let i = 0; i < LOOP_SAMPLES; i++) {
    loopL[i] *= norm;
    loopR[i] *= norm;
  }
  for (let i = 0; i < seam; i++) {
    const t = i / seam;
    const endIdx = LOOP_SAMPLES - seam + i;
    const midL = (loopL[endIdx] + loopL[i]) * 0.5;
    const midR = (loopR[endIdx] + loopR[i]) * 0.5;
    loopL[endIdx] = loopL[endIdx] * (1 - t * 0.5) + midL * (t * 0.5);
    loopR[endIdx] = loopR[endIdx] * (1 - t * 0.5) + midR * (t * 0.5);
    loopL[i] = midL * ((1 - t) * 0.5) + loopL[i] * (0.5 + t * 0.5);
    loopR[i] = midR * ((1 - t) * 0.5) + loopR[i] * (0.5 + t * 0.5);
  }

  // Write 16-bit PCM WAV
  const dataSize = LOOP_SAMPLES * 4; // 2 channels * 2 bytes
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(2, 22); // Stereo
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < LOOP_SAMPLES; i++) {
    const sL = Math.max(-1, Math.min(1, loopL[i]));
    const sR = Math.max(-1, Math.min(1, loopR[i]));
    buf.writeInt16LE(Math.round(sL * 32767), offset);
    buf.writeInt16LE(Math.round(sR * 32767), offset + 2);
    offset += 4;
  }

  const outDir = path.resolve('public/assets/audio');
  fs.mkdirSync(outDir, { recursive: true });
  const wavPath = path.join(outDir, 'dynasty_theme_master.wav');
  fs.writeFileSync(wavPath, buf);
  console.log(`Master WAV written: ${wavPath} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`);
}

renderWav();
