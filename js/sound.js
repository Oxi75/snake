// Geräusche – komplett im Browser synthetisiert (Web Audio), ohne Audiodateien.
//   fressen  → Schmatzen
//   crash    → dumpfer Aufprall + „Autsch!“ (Formant-Synthese)
//   nextleve → kurzer Jingle „Level geschafft“
//   beifall  → Fanfare mit Applaus

let noiseCache = new WeakMap();

function noiseBuffer(ctx) {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buf);
  }
  return buf;
}

/** Hüllkurve: Anstieg in a Sekunden auf peak, danach exponentieller Abfall über d Sekunden. */
function env(ctx, t, peak, a, d) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  return g;
}

function noise(ctx, t, dur, out, { type = 'bandpass', freq = 1000, q = 1, peak = 0.5, a = 0.002 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = env(ctx, t, peak, a, dur);
  src.connect(f).connect(g).connect(out);
  src.start(t, Math.random() * 0.5);
  src.stop(t + a + dur + 0.05);
  return f;
}

function tone(ctx, t, dur, out, { type = 'sine', f0 = 440, f1 = f0, peak = 0.3, a = 0.005 } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + a + dur);
  const g = env(ctx, t, peak, a, dur);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + a + dur + 0.05);
}

// ---------------------------------------------------------------------------

/** Schmatzen: feuchte Schnalzer (gefiltertes Rauschen) mit kurzem tiefem „Mampf“. */
function smack(ctx, t, out) {
  [0, 0.13, 0.24].forEach((dt, i) => {
    const s = t + dt;
    noise(ctx, s, 0.035, out, { freq: 1800 + Math.random() * 900, q: 2.5, peak: 0.9 - i * 0.2 });
    noise(ctx, s + 0.012, 0.06, out, { type: 'lowpass', freq: 700, q: 0.7, peak: 0.35 });
    tone(ctx, s + 0.01, 0.07, out, { f0: 210 - i * 30, f1: 110, peak: 0.35 });
  });
  return 0.4;
}

/** „Autsch!“: Aufprall, dann Vokal a→u mit fallender Tonhöhe, dann „tsch“. */
function ouch(ctx, t, out) {
  // Aufprall
  noise(ctx, t, 0.18, out, { type: 'lowpass', freq: 350, q: 0.8, peak: 1.0 });
  tone(ctx, t, 0.2, out, { f0: 110, f1: 40, peak: 0.6 });

  // Stimme: Sägezahn mit Vibrato durch drei Formantfilter
  const v = t + 0.1, dur = 0.38;
  const src = ctx.createOscillator();
  src.type = 'sawtooth';
  src.frequency.setValueAtTime(330, v);
  src.frequency.linearRampToValueAtTime(380, v + 0.06);
  src.frequency.exponentialRampToValueAtTime(190, v + dur);
  const vib = ctx.createOscillator();
  const vibAmt = ctx.createGain();
  vib.frequency.value = 7;
  vibAmt.gain.value = 9;
  vib.connect(vibAmt).connect(src.frequency);

  const voice = ctx.createGain();
  voice.gain.setValueAtTime(0.0001, v);
  voice.gain.linearRampToValueAtTime(0.9, v + 0.03);
  voice.gain.setValueAtTime(0.9, v + dur - 0.1);
  voice.gain.exponentialRampToValueAtTime(0.0001, v + dur);

  const formants = [   // [Start „a“, Ende „u“, Güte, Pegel]
    [850, 330, 6, 1.0],
    [1250, 750, 8, 0.6],
    [2600, 2300, 10, 0.25],
  ];
  for (const [fa, fu, q, lvl] of formants) {
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = q;
    bp.frequency.setValueAtTime(fa, v);
    bp.frequency.setValueAtTime(fa, v + 0.1);
    bp.frequency.exponentialRampToValueAtTime(fu, v + 0.26);
    const g = ctx.createGain();
    g.gain.value = lvl * 2.2;
    src.connect(bp).connect(g).connect(voice);
  }
  voice.connect(out);
  src.start(v);
  vib.start(v);
  src.stop(v + dur + 0.05);
  vib.stop(v + dur + 0.05);

  // „tsch“
  const s = v + dur - 0.04;
  noise(ctx, s, 0.2, out, { type: 'bandpass', freq: 3200, q: 1.2, peak: 0.55, a: 0.03 });
  noise(ctx, s, 0.16, out, { type: 'highpass', freq: 5000, q: 0.7, peak: 0.25, a: 0.03 });
  return 0.75;
}

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12);   // MIDI-Nummer → Hz

/** Aufsteigender Jingle. */
function jingle(ctx, t, out) {
  const seq = [[72, 0], [76, 0.11], [79, 0.22], [84, 0.33]];
  for (const [n, dt] of seq) {
    tone(ctx, t + dt, dt === 0.33 ? 0.45 : 0.1, out, { type: 'square', f0: NOTE(n), peak: 0.13 });
    tone(ctx, t + dt, dt === 0.33 ? 0.45 : 0.1, out, { type: 'triangle', f0: NOTE(n - 12), peak: 0.2 });
  }
  return 0.9;
}

/** Fanfare und Applaus aus vielen kleinen Klatschern. */
function cheer(ctx, t, out) {
  const seq = [[67, 0, 0.12], [67, 0.14, 0.08], [67, 0.24, 0.08], [72, 0.34, 0.5]];
  for (const [n, dt, d] of seq) {
    tone(ctx, t + dt, d, out, { type: 'sawtooth', f0: NOTE(n), peak: 0.08 });
    tone(ctx, t + dt, d, out, { type: 'triangle', f0: NOTE(n + 4), peak: 0.12 });
    tone(ctx, t + dt, d, out, { type: 'triangle', f0: NOTE(n - 12), peak: 0.15 });
  }
  const start = t + 0.3, len = 1.6;
  for (let i = 0; i < 90; i++) {
    const r = Math.random();
    const dt = r * len;
    const fade = 1 - dt / len;
    noise(ctx, start + dt, 0.025 + Math.random() * 0.02, out,
      { freq: 900 + Math.random() * 1600, q: 1.5, peak: (0.25 + Math.random() * 0.35) * fade });
  }
  return start - t + len + 0.1;
}

const VOICES = { fressen: smack, crash: ouch, nextleve: jingle, beifall: cheer };

/** Spielt einen Klang in einen beliebigen (auch Offline-)AudioContext; liefert die Dauer in Sekunden. */
export function renderSound(ctx, name, t, out) {
  return VOICES[name]?.(ctx, t, out) ?? 0;
}

export class Sounds {
  constructor(enabled) {
    this.enabled = enabled;
    this.ctx = null;
    // Mobile Browser erlauben Ton erst nach einer Nutzeraktion
    const unlock = () => { this.context()?.resume?.(); };
    for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, unlock, { passive: true });
  }

  context() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.6;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
    }
    return this.ctx;
  }

  /** Spielt einen Klang; das Promise ist erfüllt, wenn er zu Ende ist (oder sofort, wenn aus). */
  play(name) {
    const ctx = this.enabled && this.context();
    if (!ctx) return Promise.resolve();
    if (ctx.state === 'suspended') ctx.resume();
    const dur = renderSound(ctx, name, ctx.currentTime + 0.01, this.master);
    return new Promise((resolve) => setTimeout(resolve, dur * 1000));
  }
}
