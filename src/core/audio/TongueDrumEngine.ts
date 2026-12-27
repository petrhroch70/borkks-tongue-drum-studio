import { SHAMANN_15_TONGUES, TONGUE_BY_TOKEN, type NoteToken } from '../../lib/drumConfig';
import type { ConcertPitchHz, ReverbPresetId, TimbreId } from '../config/appSettings';

/**
 * Volitelný externí nebo uživatelem nahraný sample bank reálného Shamann 14″.
 * Pokud je pro daný jazýček nahraný skutečný AudioBuffer, engine jej použije
 * místo modálního fyzikálního modelu.
 */
export interface SampleBankOverlay {
  getBuffer(token: NoteToken): AudioBuffer | null;
  hasAny(): boolean;
  count(): number;
}

interface ActiveVoice {
  stopAt: (when: number) => void;
}

interface TimbreProfile {
  sustainSec: number;
  fundamentalGain: number;
  detunePairCents: number;
  octaveGain: number;
  octaveSwellMs: number;
  octaveDecayRatio: number;
  cantileverModeRatio: number; // Euler-Bernoulli U-cut tongue mode (~2.756)
  cantileverGain: number;
  cantileverDecaySec: number;
  upperModeRatio: number;
  upperModeGain: number;
  upperModeDecaySec: number;
  cavityBloomGain: number;
  sympatheticGain: number;
  attackMs: number;
  malletThumpGain: number;
  malletThumpHz: number;
  strikeNoiseGain: number;
  strikeNoiseFreqMult: number;
  brightnessMult: number;
}

/**
 * Akustické profily kalibrované pro ocelový 14″ tongue drum Shamann Silver (15 tónů C dur, E3–E5).
 */
const TIMBRE_PROFILES: Readonly<Record<TimbreId, TimbreProfile>> = {
  mallet: {
    sustainSec: 3.65,
    fundamentalGain: 0.35,
    detunePairCents: 1.85,
    octaveGain: 0.145,
    octaveSwellMs: 22,
    octaveDecayRatio: 0.64,
    cantileverModeRatio: 2.756,
    cantileverGain: 0.032,
    cantileverDecaySec: 0.34,
    upperModeRatio: 5.404,
    upperModeGain: 0.008,
    upperModeDecaySec: 0.11,
    cavityBloomGain: 0.125,
    sympatheticGain: 0.022,
    attackMs: 7.5,
    malletThumpGain: 0.14,
    malletThumpHz: 240,
    strikeNoiseGain: 0.055,
    strikeNoiseFreqMult: 2.1,
    brightnessMult: 4.8,
  },
  finger: {
    sustainSec: 2.35,
    fundamentalGain: 0.31,
    detunePairCents: 1.35,
    octaveGain: 0.072,
    octaveSwellMs: 28,
    octaveDecayRatio: 0.5,
    cantileverModeRatio: 2.756,
    cantileverGain: 0.011,
    cantileverDecaySec: 0.15,
    upperModeRatio: 5.404,
    upperModeGain: 0.002,
    upperModeDecaySec: 0.05,
    cavityBloomGain: 0.095,
    sympatheticGain: 0.015,
    attackMs: 14.5,
    malletThumpGain: 0.09,
    malletThumpHz: 185,
    strikeNoiseGain: 0.032,
    strikeNoiseFreqMult: 1.35,
    brightnessMult: 2.9,
  },
  ethereal: {
    sustainSec: 4.7,
    fundamentalGain: 0.31,
    detunePairCents: 3.4,
    octaveGain: 0.185,
    octaveSwellMs: 36,
    octaveDecayRatio: 0.8,
    cantileverModeRatio: 2.998,
    cantileverGain: 0.044,
    cantileverDecaySec: 0.85,
    upperModeRatio: 4.006,
    upperModeGain: 0.015,
    upperModeDecaySec: 0.38,
    cavityBloomGain: 0.105,
    sympatheticGain: 0.034,
    attackMs: 11,
    malletThumpGain: 0.075,
    malletThumpHz: 210,
    strikeNoiseGain: 0.025,
    strikeNoiseFreqMult: 2.5,
    brightnessMult: 5.6,
  },
};

/**
 * Sympatické vazby uvnitř jednoho ocelového těla Shamann 14″:
 * úder na jazýček jemně rozezvučí jeho oktávový/kvintový protějšek na stejném plechu.
 */
const SYMPATHETIC_NEIGHBORS: Readonly<Partial<Record<NoteToken, readonly NoteToken[]>>> = {
  '3.': ['3', '7.'],
  '4.': ['4', '1'],
  '5.': ['5', '2'],
  '6.': ['6', '3'],
  '7.': ['7', '3.'],
  '1': ['1°', '5'],
  '2': ['2°', '6'],
  '3': ['3°', '3.'],
  '4': ['1°', '4.'],
  '5': ['2°', '5.'],
  '6': ['3°', '6.'],
  '7': ['7.', '3°'],
  '1°': ['1', '5'],
  '2°': ['2', '6'],
  '3°': ['3', '7'],
};

const REVERB_CONFIG: Readonly<
  Record<ReverbPresetId, { durationSec: number; decay: number; lpHz: number }>
> = {
  room: { durationSec: 1.15, decay: 3.5, lpHz: 4400 },
  hall: { durationSec: 2.35, decay: 2.6, lpHz: 3600 },
  cathedral: { durationSec: 3.8, decay: 2.05, lpHz: 2950 },
};

/**
 * Tvrdý strop výstupu −1 dBFS = 10^(-1/20) ≈ 0.89125.
 */
export const LIMITER_CEILING_LINEAR = Math.pow(10, -1 / 20);

export function createHardLimiterCurve(samples = 1024): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const limit = LIMITER_CEILING_LINEAR;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / (samples - 1) - 1;
    const abs = Math.abs(x);
    if (abs <= limit * 0.92) {
      curve[i] = x;
    } else {
      const excess = abs - limit * 0.92;
      const room = limit * 0.08;
      const shaped = limit * 0.92 + room * Math.tanh(excess / room);
      curve[i] = Math.sign(x) * Math.min(limit, shaped);
    }
  }
  return curve;
}

export function freqForToken(token: NoteToken, concertPitchHz: ConcertPitchHz = 440): number {
  const spec = TONGUE_BY_TOKEN[token];
  if (!spec) return 261.63;
  return spec.freq * (concertPitchHz / 440);
}

/**
 * Realistický akustický audio engine pro 15tónový ocelový tongue drum Shamann 14″ C dur Silver:
 * - Fyzikální modální model ocelového jazyka (Euler-Bernoulli 2,756× + oktávový swell + Helmholtzova dutina + ráz gumové paličky + sympatická rezonance ostatních jazýčků + mikrofonní body EQ)
 * - Podpora vlastních nahraných 15tónových samplů konkrétního fyzického kusu (SampleBankOverlay)
 * - True-Bypass Space Reverb s časnými odrazy (Early Reflections) a difuzním dozvukem
 * - Povinný tvrdý limiter −1 dB na master výstupu + AnalyserNode pro živé spektrum
 */
export class TongueDrumEngine {
  private ctx: AudioContext | null = null;
  private voiceBus: GainNode | null = null;
  private bodyWarmthEq: BiquadFilterNode | null = null;
  private airRollOffEq: BiquadFilterNode | null = null;
  private dryGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private reverbTone: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private limiterComp: DynamicsCompressorNode | null = null;
  private limiterClip: WaveShaperNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private irCache = new Map<ReverbPresetId, AudioBuffer>();
  private activeByToken = new Map<string, ActiveVoice[]>();

  private masterVolume = 0.85;
  private timbre: TimbreId = 'mallet';
  private reverbEnabled = true;
  private reverbMix = 0.24;
  private reverbPreset: ReverbPresetId = 'hall';
  private concertPitchHz: ConcertPitchHz = 440;
  private reverbRouted = false;
  private sampleOverlay: SampleBankOverlay | null = null;
  private strikeCounter = 0;

  get audioContext(): AudioContext | null {
    return this.ctx;
  }

  get masterInputNode(): GainNode | null {
    return this.masterGain;
  }

  get isUnlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  setSampleOverlay(overlay: SampleBankOverlay | null): void {
    this.sampleOverlay = overlay;
  }

  getCustomSampleCount(): number {
    return this.sampleOverlay?.count() ?? 0;
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureGraph();
    if (!ctx) return false;
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  setMasterVolume(vol: number): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  setTimbre(timbre: TimbreId): void {
    this.timbre = timbre;
  }

  setConcertPitch(hz: ConcertPitchHz): void {
    this.concertPitchHz = hz;
  }

  setReverb(enabled: boolean, mix: number, preset: ReverbPresetId): void {
    const presetChanged = preset !== this.reverbPreset;
    this.reverbEnabled = enabled;
    this.reverbMix = Math.max(0, Math.min(0.75, mix));
    this.reverbPreset = preset;
    this.syncReverbRouting(presetChanged);
  }

  playToken(token: NoteToken, velocity = 0.88, timbreOverride?: TimbreId): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.voiceBus) return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
    }

    const vel = Math.max(0.15, Math.min(1, velocity));
    const freq = freqForToken(token, this.concertPitchHz);

    // 1) Nahraný reálný sample konkrétního fyzického kusu má vždy přednost
    const sampleBuf = this.sampleOverlay?.getBuffer(token) ?? null;
    if (sampleBuf) {
      this.triggerSampleVoice(ctx, token, sampleBuf, vel);
      return;
    }

    // 2) Jinak studiový fyzikální model Shamann 14″ Silver
    this.triggerModalSteelVoice(ctx, token, freq, vel, timbreOverride ?? this.timbre);
  }

  playTestArpeggio(): void {
    const tokens: NoteToken[] = ['3.', '1', '3', '5', '1°'];
    tokens.forEach((tok, idx) => {
      window.setTimeout(() => this.playToken(tok, 0.8), idx * 165);
    });
  }

  /**
   * Perkusivní „Shell Slap“ — autentický tlumený kovovo-perkusivní zvuk při klepnutí
   * na vnější ocelový okraj kotle (inspirace Dinglo / moderní handpan groove).
   */
  playShellSlap(velocity = 0.85): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const vel = Math.max(0.2, Math.min(1, velocity));

    // Krátký kovový tón těla (~380 -> 145 Hz)
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(390, now);
    osc.frequency.exponentialRampToValueAtTime(145, now + 0.042);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26 * vel, now + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.075);

    // Ostrý perkusivní slap transient
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1850;
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.value = 0;
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(0.22 * vel, now + 0.002);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.045);
    }
  }

  playMetronomeClick(accent: boolean): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1160 : 820, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 620 : 460, now + 0.03);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(accent ? 0.15 : 0.085, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playUiCue(cue: 'count' | 'go' | 'fanfare'): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.masterGain) return;
    if (ctx.state !== 'running') void ctx.resume().catch(() => {});

    if (cue === 'fanfare') {
      (['1', '3', '5', '1°'] as NoteToken[]).forEach((t, i) => {
        window.setTimeout(() => this.playToken(t, 0.72, 'ethereal'), i * 95);
      });
      return;
    }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    g.gain.value = 0;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(cue === 'go' ? 880 : 587.33, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (cue === 'go' ? 0.19 : 0.095));
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  panic(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const list of this.activeByToken.values()) {
      for (const v of list) v.stopAt(now + 0.03);
    }
    this.activeByToken.clear();
  }

  readSpectrum(out: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isUnlocked) return false;
    this.analyser.getByteFrequencyData(out);
    return true;
  }

  dispose(): void {
    this.panic();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.voiceBus = null;
    this.bodyWarmthEq = null;
    this.airRollOffEq = null;
    this.dryGain = null;
    this.reverbSend = null;
    this.convolver = null;
    this.reverbTone = null;
    this.masterGain = null;
    this.analyser = null;
    this.limiterComp = null;
    this.limiterClip = null;
    this.noiseBuffer = null;
    this.irCache.clear();
    this.reverbRouted = false;
  }

  // ---- interní audio graf ----

  private ensureGraph(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (typeof window === 'undefined') return null;

    const w = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AC = w.AudioContext ?? w.webkitAudioContext;
    if (!AC) return null;

    const ctx = new AC({ latencyHint: 'balanced' });
    this.ctx = ctx;

    this.voiceBus = ctx.createGain();
    this.voiceBus.gain.value = 1;

    // Akustické tělo 14″ ocelového kotle (blízké snímání kondenzátorovým mikrofonem)
    this.bodyWarmthEq = ctx.createBiquadFilter();
    this.bodyWarmthEq.type = 'peaking';
    this.bodyWarmthEq.frequency.value = 265;
    this.bodyWarmthEq.Q.value = 1.05;
    this.bodyWarmthEq.gain.value = 2.4;

    this.airRollOffEq = ctx.createBiquadFilter();
    this.airRollOffEq.type = 'lowpass';
    this.airRollOffEq.frequency.value = 6800;
    this.airRollOffEq.Q.value = 0.55;

    this.voiceBus.connect(this.bodyWarmthEq);
    this.bodyWarmthEq.connect(this.airRollOffEq);

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.masterVolume;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;

    // Povinný tvrdý limiter −1 dB
    this.limiterComp = ctx.createDynamicsCompressor();
    this.limiterComp.threshold.value = -1.0;
    this.limiterComp.knee.value = 0;
    this.limiterComp.ratio.value = 20;
    this.limiterComp.attack.value = 0.001;
    this.limiterComp.release.value = 0.065;

    this.limiterClip = ctx.createWaveShaper();
    this.limiterClip.curve = createHardLimiterCurve();
    this.limiterClip.oversample = '2x';

    // Výchozí True-Bypass větev: airRollOffEq -> masterGain -> analyser -> limiterComp -> limiterClip -> destination
    this.airRollOffEq.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.limiterComp);
    this.limiterComp.connect(this.limiterClip);
    this.limiterClip.connect(ctx.destination);

    this.noiseBuffer = this.buildNoiseBuffer(ctx);
    this.reverbRouted = false;
    this.syncReverbRouting(true);

    return ctx;
  }

  private syncReverbRouting(rebuildIr: boolean): void {
    if (!this.ctx || !this.airRollOffEq || !this.masterGain || !this.dryGain) return;

    if (!this.reverbEnabled || this.reverbMix <= 0.005) {
      if (this.reverbRouted) {
        try {
          this.airRollOffEq.disconnect();
          this.dryGain.disconnect();
          this.reverbSend?.disconnect();
        } catch {
          // ignore
        }
        this.airRollOffEq.connect(this.masterGain);
        this.reverbRouted = false;
      }
      return;
    }

    if (!this.convolver || !this.reverbSend || !this.reverbTone) {
      this.convolver = this.ctx.createConvolver();
      this.reverbTone = this.ctx.createBiquadFilter();
      this.reverbTone.type = 'lowpass';
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.connect(this.convolver);
      this.convolver.connect(this.reverbTone);
      this.reverbTone.connect(this.masterGain);
    }

    if (rebuildIr || !this.convolver.buffer) {
      this.convolver.buffer = this.getOrCreateImpulse(this.ctx, this.reverbPreset);
    }

    const cfg = REVERB_CONFIG[this.reverbPreset];
    this.reverbTone.frequency.setTargetAtTime(cfg.lpHz, this.ctx.currentTime, 0.02);
    this.reverbSend.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.02);
    this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.22, this.ctx.currentTime, 0.02);

    if (!this.reverbRouted) {
      try {
        this.airRollOffEq.disconnect();
      } catch {
        // ignore
      }
      this.airRollOffEq.connect(this.dryGain);
      this.dryGain.connect(this.masterGain);
      this.airRollOffEq.connect(this.reverbSend);
      this.reverbRouted = true;
    }
  }

  /**
   * Stereo impulsní odezva s časnými odrazy (Early Reflections 7–42 ms)
   * a teplým exponenciálním difuzním dozvukem místnosti.
   */
  private getOrCreateImpulse(ctx: AudioContext, preset: ReverbPresetId): AudioBuffer {
    const cached = this.irCache.get(preset);
    if (cached) return cached;

    const { durationSec, decay } = REVERB_CONFIG[preset];
    const sr = ctx.sampleRate;
    const length = Math.floor(sr * durationSec);
    const buffer = ctx.createBuffer(2, length, sr);

    const earlyTapsMs = [
      { ms: 8.5, gainL: 0.42, gainR: 0.26 },
      { ms: 14.2, gainL: 0.22, gainR: 0.38 },
      { ms: 21.8, gainL: 0.31, gainR: 0.19 },
      { ms: 31.4, gainL: 0.16, gainR: 0.27 },
      { ms: 41.0, gainL: 0.2, gainR: 0.14 },
    ];

    let seed = preset === 'room' ? 1137 : preset === 'hall' ? 4219 : 9901;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };

    const tailStart = Math.floor(sr * 0.018);
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch);
      for (const tap of earlyTapsMs) {
        const idx = Math.floor((tap.ms / 1000) * sr);
        if (idx < length) {
          data[idx] = (data[idx] ?? 0) + (ch === 0 ? tap.gainL : tap.gainR);
        }
      }
      let lp = 0;
      for (let i = tailStart; i < length; i += 1) {
        const t = (i - tailStart) / (length - tailStart);
        const env = Math.min(1, t * 24) * Math.pow(1 - t, decay);
        const white = nextRand();
        lp = lp * 0.66 + white * 0.34;
        data[i] = (data[i] ?? 0) + lp * env * 0.52;
      }
    }

    this.irCache.set(preset, buffer);
    return buffer;
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let seed = 7717;
    for (let i = 0; i < len; i += 1) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      ch[i] = (seed >>> 16) / 32768 - 1;
    }
    return buf;
  }

  private registerVoice(token: string, voice: ActiveVoice): void {
    const list = this.activeByToken.get(token) ?? [];
    if (list.length >= 3) {
      const oldest = list.shift();
      if (oldest && this.ctx) oldest.stopAt(this.ctx.currentTime + 0.045);
    }
    list.push(voice);
    this.activeByToken.set(token, list);
  }

  private unregisterVoice(token: string, voice: ActiveVoice): void {
    const list = this.activeByToken.get(token);
    if (!list) return;
    const idx = list.indexOf(voice);
    if (idx >= 0) list.splice(idx, 1);
    if (list.length === 0) this.activeByToken.delete(token);
  }

  private triggerSampleVoice(
    ctx: AudioContext,
    token: NoteToken,
    buffer: AudioBuffer,
    vel: number
  ): void {
    if (!this.voiceBus) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = this.concertPitchHz / 440;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(Math.pow(vel, 1.2) * 0.9, now + 0.004);

    src.connect(gain);
    gain.connect(this.voiceBus);

    const voice: ActiveVoice = {
      stopAt: (when: number) => {
        try {
          gain.gain.cancelScheduledValues(when);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), when);
          gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.05);
          src.stop(when + 0.06);
        } catch {
          // ignore
        }
      },
    };
    this.registerVoice(token, voice);
    src.onended = () => {
      src.disconnect();
      gain.disconnect();
      this.unregisterVoice(token, voice);
    };
    src.start(now);
  }

  private triggerModalSteelVoice(
    ctx: AudioContext,
    token: NoteToken,
    freq: number,
    vel: number,
    timbre: TimbreId
  ): void {
    if (!this.voiceBus) return;
    const p = TIMBRE_PROFILES[timbre];
    const now = ctx.currentTime;

    // Organická mikro-variace, aby po sobě jdoucí údery nezníly strojově identicky
    this.strikeCounter += 1;
    const microVar = ((this.strikeCounter * 37) % 11) / 11 - 0.5; // -0.5..+0.5
    const microBright = 1 + microVar * 0.08;
    const microAtk = 1 + microVar * 0.14;

    // Nižší jazyky (velký střed 3. E3 a basy) znějí přirozeně déle než malé horní jazýčky
    const registerFactor = Math.max(0.68, Math.min(1.32, 320 / freq));
    const sustain = p.sustainSec * Math.pow(registerFactor, 0.42);
    const velCurve = Math.pow(vel, 1.22);
    const attackSec = (p.attackMs / 1000) * microAtk;

    const voiceGain = ctx.createGain();
    voiceGain.gain.setValueAtTime(1, now);

    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    const startCut = Math.min(9200, freq * p.brightnessMult * (0.58 + 0.52 * vel) * microBright);
    const endCut = Math.min(4200, freq * 2.05);
    toneFilter.frequency.setValueAtTime(startCut, now);
    toneFilter.frequency.exponentialRampToValueAtTime(Math.max(220, endCut), now + sustain * 0.6);
    toneFilter.Q.value = 0.62;

    // Realistická stereo pozice podle reálného úhlu jazýčku na 14″ bubnu
    const spec = TONGUE_BY_TOKEN[token];
    const panVal = spec && !spec.isCenter ? Math.sin((spec.angleDeg * Math.PI) / 180) * 0.34 : 0;
    const panner =
      typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;

    toneFilter.connect(voiceGain);
    if (panner) {
      panner.pan.value = panVal;
      voiceGain.connect(panner);
      panner.connect(this.voiceBus);
    } else {
      voiceGain.connect(this.voiceBus);
    }

    const oscs: OscillatorNode[] = [];
    const spawnPartial = (
      type: OscillatorType,
      fStart: number,
      fEnd: number,
      peak: number,
      decaySec: number,
      atkSec: number,
      pitchDropSec = 0.024
    ) => {
      if (peak <= 0.0005) return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0;
      osc.type = type;
      osc.frequency.setValueAtTime(fStart, now);
      if (fStart !== fEnd) {
        osc.frequency.exponentialRampToValueAtTime(fEnd, now + pitchDropSec);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak * velCurve, now + atkSec);
      g.gain.exponentialRampToValueAtTime(0.0001, now + decaySec);
      osc.connect(g);
      g.connect(toneFilter);
      osc.start(now);
      osc.stop(now + decaySec + 0.06);
      oscs.push(osc);
    };

    // 1. Základní rezonanční mód jazyka + přirozený sekundární mód sousední stěny (teplý shimmer oceli)
    const detuneRatio = Math.pow(2, p.detunePairCents / 1200);
    spawnPartial('sine', freq * 1.0038, freq, p.fundamentalGain * 0.64, sustain, attackSec);
    spawnPartial(
      'sine',
      freq * detuneRatio * 1.0022,
      freq * detuneRatio,
      p.fundamentalGain * 0.4,
      sustain * 0.92,
      attackSec * 1.25
    );

    // 2. Charakteristický oktávový podtón 14″ tongue drumu s přirozeným opožděným bloomem
    spawnPartial(
      'sine',
      freq * 2.0025,
      freq * 2.0012,
      p.octaveGain * (0.7 + 0.35 * vel),
      sustain * p.octaveDecayRatio,
      p.octaveSwellMs / 1000
    );

    // 3. Kovový ohybový mód U-jazyka (Euler-Bernoulli ~2,756× f)
    spawnPartial(
      'sine',
      freq * p.cantileverModeRatio,
      freq * p.cantileverModeRatio,
      p.cantileverGain * (0.45 + 0.65 * vel),
      p.cantileverDecaySec,
      0.0045
    );

    // 4. Jemný vysoký alikvót při silnějším úderu
    if (vel > 0.52) {
      spawnPartial(
        'triangle',
        freq * p.upperModeRatio,
        freq * p.upperModeRatio,
        p.upperModeGain * (vel - 0.35),
        p.upperModeDecaySec,
        0.003
      );
    }

    // 5. Helmholtzova rezonance dutiny 14″ ocelového kotle (118–138 Hz)
    const cavityHz = 122 + (freq - 165) * 0.032;
    spawnPartial('sine', cavityHz * 1.06, cavityHz, p.cavityBloomGain, 0.28, 0.007, 0.045);

    // 6. Ráz gumové paličky / bříška prstu (měkký nízko-střední thump bez digitálního kliknutí)
    spawnPartial(
      'sine',
      p.malletThumpHz * 1.65,
      p.malletThumpHz * 0.68,
      p.malletThumpGain,
      0.042,
      0.0025,
      0.026
    );

    // 7. Sympatická rezonance ostatních jazýčků v jednom ocelovém těle
    const neighbors = SYMPATHETIC_NEIGHBORS[token] ?? [];
    for (const nTok of neighbors) {
      const nFreq = freqForToken(nTok, this.concertPitchHz);
      spawnPartial(
        'sine',
        nFreq,
        nFreq,
        p.sympatheticGain,
        sustain * 0.58,
        0.045
      );
    }

    // 8. Krátký akustický transient dotyku paličky s plechem
    let noiseSrc: AudioBufferSourceNode | null = null;
    if (this.noiseBuffer && p.strikeNoiseGain > 0) {
      noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(2800, freq * p.strikeNoiseFreqMult);
      bp.Q.value = 2.1;

      const ng = ctx.createGain();
      ng.gain.value = 0;
      ng.gain.setValueAtTime(0.0001, now);
      ng.gain.linearRampToValueAtTime(p.strikeNoiseGain * velCurve, now + 0.002);
      ng.gain.exponentialRampToValueAtTime(0.0001, now + (timbre === 'finger' ? 0.02 : 0.013));

      noiseSrc.connect(bp);
      bp.connect(ng);
      ng.connect(voiceGain);
      noiseSrc.start(now);
      noiseSrc.stop(now + 0.038);
    }

    const voice: ActiveVoice = {
      stopAt: (when: number) => {
        try {
          voiceGain.gain.cancelScheduledValues(when);
          voiceGain.gain.setValueAtTime(Math.max(0.0001, voiceGain.gain.value), when);
          voiceGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
          for (const o of oscs) {
            try {
              o.stop(when + 0.055);
            } catch {
              // already stopped
            }
          }
          noiseSrc?.stop(when + 0.02);
        } catch {
          // ignore
        }
      },
    };

    this.registerVoice(token, voice);
    const primaryOsc = oscs[0];
    if (primaryOsc) {
      primaryOsc.onended = () => {
        try {
          toneFilter.disconnect();
          voiceGain.disconnect();
          panner?.disconnect();
        } catch {
          // ignore
        }
        this.unregisterVoice(token, voice);
      };
    }
  }
}

export const ALL_SHAMANN_TOKENS: readonly NoteToken[] = SHAMANN_15_TONGUES.map((t) => t.token);
