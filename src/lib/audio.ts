/**
 * Lehký Web Audio syntezátor (bez knihoven) + metronom.
 * AudioContext se vytváří až při prvním volání ensure() z uživatelského gesta.
 */
export type Timbre = 'mallet' | 'finger';

let ctx: AudioContext | null = null;

export function ensureAudio(): AudioContext | null {
  try {
    if (!ctx) {
      const w = window as unknown as {
        AudioContext?: typeof AudioContext;
        webkitAudioContext?: typeof AudioContext;
      };
      const AC = w.AudioContext || w.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    // iOS Safari: po zamčení displeje nebo hovoru bývá stav „interrupted“, ne „suspended“.
    if (ctx.state !== 'running') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  } catch {
    return null;
  }
}

/** Existující kontext bez jeho vytvoření. */
export function getAudioContext(): AudioContext | null {
  return ctx;
}

/** Zahraje jeden úder jazýčku o dané frekvenci. */
export function playDrumNote(freq: number, timbre: Timbre = 'mallet'): void {
  try {
    const c = ensureAudio();
    if (!c) return;

    const now = c.currentTime;
    const isFinger = timbre === 'finger';
    const sustain = isFinger ? 1.5 : 2.2;

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isFinger ? freq * 3.0 : freq * 4.8, now);
    filter.frequency.exponentialRampToValueAtTime(freq * 1.7, now + sustain * 0.7);
    filter.connect(c.destination);

    const osc1 = c.createOscillator();
    const g1 = c.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq * 1.004, now);
    osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.025);
    g1.gain.setValueAtTime(0.0001, now);
    g1.gain.linearRampToValueAtTime(isFinger ? 0.28 : 0.36, now + (isFinger ? 0.016 : 0.008));
    g1.gain.exponentialRampToValueAtTime(0.0005, now + sustain);
    osc1.connect(g1);
    g1.connect(filter);

    const osc2 = c.createOscillator();
    const g2 = c.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2.0, now);
    g2.gain.setValueAtTime(0.0001, now);
    g2.gain.linearRampToValueAtTime(isFinger ? 0.04 : 0.095, now + 0.025);
    g2.gain.exponentialRampToValueAtTime(0.0003, now + sustain * 0.55);
    osc2.connect(g2);
    g2.connect(filter);

    const osc3 = c.createOscillator();
    const g3 = c.createGain();
    osc3.type = 'triangle';
    osc3.frequency.setValueAtTime(freq * 2.76, now);
    g3.gain.setValueAtTime(0.0001, now);
    g3.gain.linearRampToValueAtTime(isFinger ? 0.01 : 0.032, now + 0.005);
    g3.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc3.connect(g3);
    g3.connect(filter);

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    osc1.stop(now + sustain + 0.05);
    osc2.stop(now + sustain * 0.6 + 0.05);
    osc3.stop(now + 0.14);
  } catch {
    /* zvuk je nepovinný */
  }
}

/** Krátké cvaknutí metronomu; accent = první doba. */
export function playMetronomeClick(accent: boolean): void {
  try {
    const c = ensureAudio();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1020 : 760, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 600 : 460, now + 0.035);
    g.gain.setValueAtTime(accent ? 0.14 : 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  } catch {
    /* zvuk je nepovinný */
  }
}
