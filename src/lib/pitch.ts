/**
 * Detekce výšky tónu z mikrofonu pro buben (bez frameworku).
 *
 * - normalizovaná autokorelace (NSDF, McLeod) jen v rozsahu lagů pro 140–720 Hz,
 * - omezená frekvence analýzy (~50 ms),
 * - stabilita 2 po sobě jdoucích snímků,
 * - ochrana před oktávovými chybami podle očekávaného tónu,
 * - úroveň signálu pro indikátor, uvolnění všech stop mikrofonu v stop().
 */
import { DRUM_MAX_HZ, DRUM_MIN_HZ } from './drumConfig';

export interface PitchTongue {
  token: string;
  czNote: string;
  freq: number;
}

export interface PitchResult {
  /** Základní frekvence v Hz, nebo -1 když nic spolehlivého nezní. */
  freq: number;
  /** Síla periodicity 0–1. */
  clarity: number;
  rms: number;
}

export const SILENCE_RMS = 0.012;
const MIN_RMS = 0.015;
const MIN_CLARITY = 0.6;
const PEAK_K = 0.9;
const FRAME = 2048;

export function computeRms(buf: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
  return Math.sqrt(sum / Math.max(1, buf.length));
}

/** NSDF jen pro lagy odpovídající [minHz, maxHz]; složitost O(N · rozsah lagů). */
export function detectPitch(
  buf: Float32Array,
  sampleRate: number,
  minHz: number = DRUM_MIN_HZ,
  maxHz: number = DRUM_MAX_HZ
): PitchResult {
  const n = Math.min(buf.length, FRAME);
  const x = buf.subarray(buf.length - n); // nejčerstvější vzorky
  const rms = computeRms(x);
  if (rms < MIN_RMS) return { freq: -1, clarity: 0, rms };

  const minLag = Math.max(2, Math.floor(sampleRate / maxHz) - 1);
  const maxLag = Math.min(Math.ceil(sampleRate / minHz) + 1, (n >> 1) - 1);
  if (maxLag <= minLag + 2) return { freq: -1, clarity: 0, rms };

  const nsdf = new Float32Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag++) {
    let acf = 0;
    let m = 0;
    for (let j = 0; j < n - lag; j++) {
      const a = x[j];
      const b = x[j + lag];
      acf += a * b;
      m += a * a + b * b;
    }
    nsdf[lag] = m > 0 ? (2 * acf) / m : 0;
  }

  // lokální maxima
  const peaks: number[] = [];
  let keyMax = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const v = nsdf[lag];
    if (v > 0 && v >= nsdf[lag - 1] && v > nsdf[lag + 1]) {
      peaks.push(lag);
      if (v > keyMax) keyMax = v;
    }
  }
  if (peaks.length === 0 || keyMax < MIN_CLARITY) return { freq: -1, clarity: keyMax, rms };

  let chosen = peaks[0];
  for (const lag of peaks) {
    if (nsdf[lag] >= PEAK_K * keyMax) {
      chosen = lag;
      break;
    }
  }

  // parabolická interpolace
  const y0 = nsdf[chosen - 1];
  const y1 = nsdf[chosen];
  const y2 = nsdf[chosen + 1];
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const lagF = chosen + Math.max(-1, Math.min(1, shift));
  return { freq: sampleRate / lagF, clarity: nsdf[chosen], rms };
}

export function centsBetween(freq: number, ref: number): number {
  return 1200 * Math.log2(freq / ref);
}

export interface TongueMatch {
  tongue: PitchTongue;
  cents: number;
}

function nearest(freq: number, tongues: readonly PitchTongue[]): TongueMatch | null {
  let best: PitchTongue | null = null;
  let bestAbs = Infinity;
  let bestCents = 0;
  for (const t of tongues) {
    const c = centsBetween(freq, t.freq);
    if (Math.abs(c) < bestAbs) {
      bestAbs = Math.abs(c);
      best = t;
      bestCents = c;
    }
  }
  return best ? { tongue: best, cents: bestCents } : null;
}

const TOLERANCE_CENTS = 48;

/**
 * Přiřadí frekvenci k jazýčku. Když je nejednoznačnost o oktávu (f, 2f, f/2),
 * vyhraje kandidát nejblíž očekávanému tónu; jinak se bere přímo naměřená frekvence.
 */
export function matchTongue(
  freq: number,
  tongues: readonly PitchTongue[],
  expectedToken?: string
): TongueMatch | null {
  if (!(freq > 0)) return null;

  if (expectedToken) {
    const expected = tongues.find((t) => t.token === expectedToken);
    if (expected) {
      let bestAbs = Infinity;
      for (const cand of [freq, freq * 2, freq / 2]) {
        const c = Math.abs(centsBetween(cand, expected.freq));
        if (c < bestAbs) bestAbs = c;
      }
      if (bestAbs <= TOLERANCE_CENTS) {
        return { tongue: expected, cents: bestAbs };
      }
    }
  }

  if (freq < DRUM_MIN_HZ * 0.95 || freq > DRUM_MAX_HZ * 1.05) return null;
  const m = nearest(freq, tongues);
  return m && Math.abs(m.cents) <= TOLERANCE_CENTS ? m : null;
}

export type MicStartResult = 'ok' | 'unsupported' | 'denied' | 'noaudio';

export interface MicOptions {
  getContext: () => AudioContext | null;
  tongues: readonly PitchTongue[];
  /** Token očekávaného dalšího tónu (pro oktávové rozhodování). */
  getExpected?: () => string | undefined;
  /** Úroveň 0–1 pro indikátor. */
  onLevel?: (level: number) => void;
  /** Stabilně slyšený tón (2 po sobě jdoucí snímky) – průběžně. */
  onHeard?: (match: TongueMatch, freq: number) => void;
  /** Nový úder (stabilní tón po tichu / nárůstu hlasitosti) – jednou na úder. */
  onHit?: (match: TongueMatch) => void;
  intervalMs?: number;
}

export class MicPitchListener {
  private opts: MicOptions;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Float32Array | null = null;
  private timer: number | null = null;
  private startId = 0;
  private stableToken: string | null = null;
  private stableCount = 0;
  private armed = true;
  private lastRms = 0;
  private minRmsSinceHit = Infinity;
  private levelSmooth = 0;
  private running = false;

  constructor(opts: MicOptions) {
    this.opts = opts;
  }

  get active(): boolean {
    return this.running;
  }

  async start(): Promise<MicStartResult> {
    if (this.running) return 'ok';
    const myId = ++this.startId;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'unsupported';
      const ctx = this.opts.getContext();
      if (!ctx) return 'noaudio';

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
        });
      } catch {
        return 'denied';
      }
      if (myId !== this.startId) {
        // mezitím proběhl stop()
        stream.getTracks().forEach((t) => t.stop());
        return 'denied';
      }

      // iOS: po povolení mikrofonu se kontext rád přepne do „suspended/interrupted“.
      if (ctx.state !== 'running') ctx.resume().catch(() => {});
      this.stream = stream;
      this.source = ctx.createMediaStreamSource(stream);
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 4096;
      this.buf = new Float32Array(this.analyser.fftSize);
      this.source.connect(this.analyser);
      this.resetTracking();
      this.running = true;
      this.schedule();
      return 'ok';
    } catch {
      this.stop();
      return 'unsupported';
    }
  }

  stop(): void {
    this.startId++;
    this.running = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.source) {
      try {
        this.source.disconnect();
      } catch {
        /* ignore */
      }
      this.source = null;
    }
    if (this.analyser) {
      try {
        this.analyser.disconnect();
      } catch {
        /* ignore */
      }
      this.analyser = null;
    }
    if (this.stream) {
      try {
        this.stream.getTracks().forEach((t) => t.stop());
      } catch {
        /* ignore */
      }
      this.stream = null;
    }
    this.buf = null;
    this.opts.onLevel?.(0);
  }

  private resetTracking(): void {
    this.stableToken = null;
    this.stableCount = 0;
    this.armed = true;
    this.lastRms = 0;
    this.minRmsSinceHit = Infinity;
    this.levelSmooth = 0;
  }

  private schedule(): void {
    if (!this.running) return;
    this.timer = window.setTimeout(() => this.tick(), this.opts.intervalMs ?? 50);
  }

  private tick(): void {
    if (!this.running || !this.analyser || !this.buf) return;
    try {
      const ctx = this.opts.getContext();
      const sr = ctx ? ctx.sampleRate : 44100;
      this.analyser.getFloatTimeDomainData(this.buf as Float32Array<ArrayBuffer>);
      const res = detectPitch(this.buf, sr);

      const lvl = Math.min(1, res.rms * 5.5);
      this.levelSmooth = Math.max(lvl, this.levelSmooth * 0.7);
      this.opts.onLevel?.(this.levelSmooth);

      // opětovné „nabití“ po úderu: ticho, nebo nový nárůst hlasitosti (nový úder)
      if (!this.armed) {
        this.minRmsSinceHit = Math.min(this.minRmsSinceHit, res.rms);
        const decayed = res.rms < SILENCE_RMS * 1.6;
        const newAttack = res.rms > this.lastRms * 1.6 && res.rms > this.minRmsSinceHit * 1.8;
        if (decayed || newAttack) this.armed = true;
      }
      this.lastRms = res.rms;

      const match = res.freq > 0 ? matchTongue(res.freq, this.opts.tongues, this.opts.getExpected?.()) : null;
      if (match) {
        if (this.stableToken === match.tongue.token) this.stableCount++;
        else {
          this.stableToken = match.tongue.token;
          this.stableCount = 1;
        }
        if (this.stableCount >= 2) {
          this.opts.onHeard?.(match, res.freq);
          if (this.armed) {
            this.armed = false;
            this.minRmsSinceHit = res.rms;
            this.opts.onHit?.(match);
          }
        }
      } else if (res.rms < SILENCE_RMS) {
        this.stableToken = null;
        this.stableCount = 0;
        this.armed = true;
      } else {
        // hluk bez čisté výšky – přeruš sérii stabilních snímků
        this.stableToken = null;
        this.stableCount = 0;
      }
    } catch {
      /* jedna chybná analýza nesmí shodit smyčku */
    }
    this.schedule();
  }
}
