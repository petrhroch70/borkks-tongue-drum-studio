import { DRUM_MAX_HZ, DRUM_MIN_HZ, SHAMANN_15_TONGUES, type NoteToken } from '../../lib/drumConfig';
import { centsBetween, computeRms } from '../../lib/pitch';
import type { AudioInputDeviceOption, ConcertPitchHz } from '../config/appSettings';

export interface MicPitchDetection {
  token: NoteToken;
  czNote: string;
  freq: number;
  cents: number;
  clarity: number;
}

export interface MicEngineOptions {
  getContext: () => AudioContext | null;
  getExpectedToken?: () => NoteToken | undefined;
  onLevel?: (level01: number) => void;
  onHeard?: (detection: MicPitchDetection | null) => void;
  onHit?: (detection: MicPitchDetection) => void;
}

export type MicStatus = 'idle' | 'starting' | 'active' | 'denied' | 'unsupported' | 'error';

const FRAME_SIZE = 2048;
const MIN_CLARITY = 0.58;
const PEAK_K = 0.9;

/**
 * Čistá NSDF (McLeod) detekce výšky tónu v rozsahu Shamann 14″ (140–720 Hz)
 * s nastavitelnou šumovou bránou pro tichý i rušnější pokoj.
 */
export function detectDrumPitchNsdf(
  buf: Float32Array,
  sampleRate: number,
  noiseGateRms = 0.015,
  minHz = DRUM_MIN_HZ,
  maxHz = DRUM_MAX_HZ
): { freq: number; clarity: number; rms: number } {
  const n = Math.min(buf.length, FRAME_SIZE);
  const x = buf.subarray(buf.length - n);
  const rms = computeRms(x);
  if (rms < noiseGateRms) return { freq: -1, clarity: 0, rms };

  const minLag = Math.max(2, Math.floor(sampleRate / maxHz) - 1);
  const maxLag = Math.min(Math.ceil(sampleRate / minHz) + 1, (n >> 1) - 1);
  if (maxLag <= minLag + 2) return { freq: -1, clarity: 0, rms };

  const nsdf = new Float32Array(maxLag + 2);
  for (let lag = minLag - 1; lag <= maxLag + 1; lag += 1) {
    let acf = 0;
    let m = 0;
    for (let j = 0; j < n - lag; j += 1) {
      const a = x[j]!;
      const b = x[j + lag]!;
      acf += a * b;
      m += a * a + b * b;
    }
    nsdf[lag] = m > 0 ? (2 * acf) / m : 0;
  }

  const peaks: number[] = [];
  let keyMax = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    const v = nsdf[lag]!;
    if (v > 0 && v >= nsdf[lag - 1]! && v > nsdf[lag + 1]!) {
      peaks.push(lag);
      if (v > keyMax) keyMax = v;
    }
  }
  if (peaks.length === 0 || keyMax < MIN_CLARITY) {
    return { freq: -1, clarity: keyMax, rms };
  }

  let chosen = peaks[0]!;
  for (const lag of peaks) {
    if (nsdf[lag]! >= PEAK_K * keyMax) {
      chosen = lag;
      break;
    }
  }

  const y0 = nsdf[chosen - 1]!;
  const y1 = nsdf[chosen]!;
  const y2 = nsdf[chosen + 1]!;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const lagF = chosen + Math.max(-1, Math.min(1, shift));
  return { freq: sampleRate / lagF, clarity: nsdf[chosen]!, rms };
}

/**
 * Přiřadí naměřenou frekvenci k jednomu z 15 jazýčků Shamann 14″.
 * Zohledňuje ladění (440/432 Hz), uživatelskou toleranci v centech i oktávovou ochranu.
 */
export function matchShamannTongue(
  freq: number,
  options: {
    concertPitchHz?: ConcertPitchHz;
    toleranceCents?: number;
    expectedToken?: NoteToken;
  } = {}
): { token: NoteToken; czNote: string; cents: number } | null {
  if (!(freq > 0)) return null;
  const scale = (options.concertPitchHz ?? 440) / 440;
  const tol = options.toleranceCents ?? 48;

  if (options.expectedToken) {
    const expected = SHAMANN_15_TONGUES.find((t) => t.token === options.expectedToken);
    if (expected) {
      const refFreq = expected.freq * scale;
      let bestCents = Infinity;
      for (const cand of [freq, freq * 2, freq / 2]) {
        const c = centsBetween(cand, refFreq);
        if (Math.abs(c) < Math.abs(bestCents)) bestCents = c;
      }
      if (Math.abs(bestCents) <= tol) {
        return { token: expected.token, czNote: expected.czNote, cents: bestCents };
      }
    }
  }

  if (freq < DRUM_MIN_HZ * 0.92 || freq > DRUM_MAX_HZ * 1.08) return null;

  let best: { token: NoteToken; czNote: string; cents: number } | null = null;
  for (const t of SHAMANN_15_TONGUES) {
    const c = centsBetween(freq, t.freq * scale);
    if (!best || Math.abs(c) < Math.abs(best.cents)) {
      best = { token: t.token, czNote: t.czNote, cents: c };
    }
  }
  return best && Math.abs(best.cents) <= tol ? best : null;
}

export async function listMicrophoneInputs(): Promise<AudioInputDeviceOption[]> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
    return [];
  }
  try {
    const list = await navigator.mediaDevices.enumerateDevices();
    return list
      .filter((d) => d.kind === 'audioinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Mikrofon ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

/**
 * Mikrofonní listener pro skutečný fyzický tongue drum.
 * Oddělený od UI (čisté src/core/), řízený fasádou DrumStudioRuntime.
 */
export class MicPitchEngine {
  private opts: MicEngineOptions;
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private buf: Float32Array<ArrayBuffer> | null = null;
  private timer: number | null = null;
  private startId = 0;

  private status: MicStatus = 'idle';
  private deviceId = '';
  private noiseGate = 0.015;
  private toleranceCents = 48;
  private concertPitchHz: ConcertPitchHz = 440;

  private stableToken: NoteToken | null = null;
  private stableCount = 0;
  private armed = true;
  private lastRms = 0;
  private minRmsSinceHit = Infinity;
  private levelSmooth = 0;
  private lastHeardAt = 0;

  constructor(opts: MicEngineOptions) {
    this.opts = opts;
  }

  get currentStatus(): MicStatus {
    return this.status;
  }

  get isActive(): boolean {
    return this.status === 'active';
  }

  configure(cfg: {
    deviceId?: string;
    noiseGate?: number;
    toleranceCents?: number;
    concertPitchHz?: ConcertPitchHz;
  }): void {
    const devChanged = cfg.deviceId !== undefined && cfg.deviceId !== this.deviceId;
    if (cfg.deviceId !== undefined) this.deviceId = cfg.deviceId;
    if (cfg.noiseGate !== undefined) this.noiseGate = cfg.noiseGate;
    if (cfg.toleranceCents !== undefined) this.toleranceCents = cfg.toleranceCents;
    if (cfg.concertPitchHz !== undefined) this.concertPitchHz = cfg.concertPitchHz;

    if (devChanged && this.isActive) {
      this.stop();
      void this.start();
    }
  }

  async start(): Promise<MicStatus> {
    if (this.status === 'active') return 'active';
    const myId = ++this.startId;
    this.status = 'starting';

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.status = 'unsupported';
      return this.status;
    }
    const ctx = this.opts.getContext();
    if (!ctx) {
      this.status = 'error';
      return this.status;
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    };
    if (this.deviceId) {
      audioConstraints.deviceId = { exact: this.deviceId };
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    } catch {
      // Fallback bez exact deviceId pokud zařízení zmizelo
      if (this.deviceId) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          });
        } catch {
          this.status = 'denied';
          return this.status;
        }
      } else {
        this.status = 'denied';
        return this.status;
      }
    }

    if (myId !== this.startId) {
      stream.getTracks().forEach((t) => t.stop());
      this.status = 'idle';
      return this.status;
    }

    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }

    this.stream = stream;
    this.source = ctx.createMediaStreamSource(stream);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 4096;
    this.buf = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    this.source.connect(this.analyser);

    this.resetTracking();
    this.status = 'active';
    this.schedule();
    return this.status;
  }

  stop(): void {
    this.startId += 1;
    this.status = 'idle';
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    try {
      this.source?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.analyser?.disconnect();
    } catch {
      // ignore
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.source = null;
    this.analyser = null;
    this.stream = null;
    this.buf = null;
    this.opts.onLevel?.(0);
    this.opts.onHeard?.(null);
  }

  private resetTracking(): void {
    this.stableToken = null;
    this.stableCount = 0;
    this.armed = true;
    this.lastRms = 0;
    this.minRmsSinceHit = Infinity;
    this.levelSmooth = 0;
    this.lastHeardAt = 0;
  }

  private schedule(): void {
    if (this.status !== 'active') return;
    this.timer = window.setTimeout(() => this.tick(), 40);
  }

  private tick(): void {
    if (this.status !== 'active' || !this.analyser || !this.buf) return;
    try {
      const ctx = this.opts.getContext();
      const sr = ctx ? ctx.sampleRate : 44100;
      this.analyser.getFloatTimeDomainData(this.buf);

      const res = detectDrumPitchNsdf(this.buf, sr, this.noiseGate);
      const lvl = Math.min(1, res.rms * 5.5);
      this.levelSmooth = Math.max(lvl, this.levelSmooth * 0.72);
      this.opts.onLevel?.(this.levelSmooth);

      const silenceRms = this.noiseGate * 0.8;
      if (!this.armed) {
        this.minRmsSinceHit = Math.min(this.minRmsSinceHit, res.rms);
        const decayed = res.rms < silenceRms * 1.6;
        const newAttack = res.rms > this.lastRms * 1.55 && res.rms > this.minRmsSinceHit * 1.75;
        if (decayed || newAttack) this.armed = true;
      }
      this.lastRms = res.rms;

      const match =
        res.freq > 0
          ? matchShamannTongue(res.freq, {
              concertPitchHz: this.concertPitchHz,
              toleranceCents: this.toleranceCents,
              expectedToken: this.opts.getExpectedToken?.(),
            })
          : null;

      if (match) {
        if (this.stableToken === match.token) {
          this.stableCount += 1;
        } else {
          this.stableToken = match.token;
          this.stableCount = 1;
        }
        if (this.stableCount >= 2) {
          const detection: MicPitchDetection = {
            token: match.token,
            czNote: match.czNote,
            freq: res.freq,
            cents: match.cents,
            clarity: res.clarity,
          };
          this.lastHeardAt = performance.now();
          this.opts.onHeard?.(detection);
          if (this.armed) {
            this.armed = false;
            this.minRmsSinceHit = res.rms;
            this.opts.onHit?.(detection);
          }
        }
      } else if (res.rms < silenceRms) {
        this.stableToken = null;
        this.stableCount = 0;
        this.armed = true;
        if (this.lastHeardAt > 0 && performance.now() - this.lastHeardAt > 450) {
          this.lastHeardAt = 0;
          this.opts.onHeard?.(null);
        }
      } else {
        this.stableToken = null;
        this.stableCount = 0;
      }
    } catch {
      // Jedna chybná analýza nesmí shodit smyčku
    }
    this.schedule();
  }
}
