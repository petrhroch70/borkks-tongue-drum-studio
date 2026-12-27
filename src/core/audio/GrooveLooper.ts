import type { NoteToken } from '../../lib/drumConfig';
import { freqForToken } from './TongueDrumEngine';
import type { ConcertPitchHz } from '../config/appSettings';

export type LooperEventKind = NoteToken | 'slap';

export interface LooperEvent {
  /** Relativní pozice ve smyčce 0..1 */
  pos01: number;
  kind: LooperEventKind;
  velocity: number;
}

export interface LooperLayer {
  id: 0 | 1 | 2;
  muted: boolean;
  events: LooperEvent[];
}

export interface LooperSnapshot {
  playing: boolean;
  recordingLayer: 0 | 1 | 2 | null;
  bars: 4 | 8;
  bpm: number;
  progress01: number;
  layers: LooperLayer[];
}

type LooperListener = (snap: LooperSnapshot) => void;
type PlayHitCallback = (kind: LooperEventKind, velocity: number) => void;

/**
 * 3vrstvý Groove Looper pro Shamann 14″ (Bas / Melodie / Ozdoby).
 * Podporuje 4 nebo 8 taktů, individuální Mute/Clear i 1-klik export smyčky do .wav!
 */
export class GrooveLooper {
  private layers: LooperLayer[] = [
    { id: 0, muted: false, events: [] },
    { id: 1, muted: false, events: [] },
    { id: 2, muted: false, events: [] },
  ];
  private playing = false;
  private recordingLayer: 0 | 1 | 2 | null = null;
  private bars: 4 | 8 = 4;
  private bpm = 88;
  private progress01 = 0;

  private rafId: number | null = null;
  private loopStartMs = 0;
  private prevPos01 = 0;

  private listeners = new Set<LooperListener>();
  private onPlayHit: PlayHitCallback;

  constructor(onPlayHit: PlayHitCallback) {
    this.onPlayHit = onPlayHit;
  }

  get loopDurationMs(): number {
    // 4 beats per bar
    return Math.round(((this.bars * 4 * 60) / this.bpm) * 1000);
  }

  getSnapshot(): LooperSnapshot {
    return {
      playing: this.playing,
      recordingLayer: this.recordingLayer,
      bars: this.bars,
      bpm: this.bpm,
      progress01: this.progress01,
      layers: this.layers.map((l) => ({ ...l, events: [...l.events] })),
    };
  }

  subscribe(fn: LooperListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  setBpm(bpm: number): void {
    this.bpm = Math.max(55, Math.min(150, Math.round(bpm)));
    this.emit();
  }

  setBars(bars: 4 | 8): void {
    this.bars = bars;
    this.emit();
  }

  togglePlay(): void {
    if (this.playing) this.stop();
    else this.startLoop(null);
  }

  toggleRecord(layerId: 0 | 1 | 2): void {
    if (this.recordingLayer === layerId) {
      this.recordingLayer = null;
      this.emit();
      return;
    }
    this.layers[layerId]!.muted = false;
    if (!this.playing) {
      this.startLoop(layerId);
    } else {
      this.recordingLayer = layerId;
      this.emit();
    }
  }

  toggleMute(layerId: 0 | 1 | 2): void {
    this.layers[layerId]!.muted = !this.layers[layerId]!.muted;
    this.emit();
  }

  clearLayer(layerId: 0 | 1 | 2): void {
    this.layers[layerId]!.events = [];
    if (this.recordingLayer === layerId) this.recordingLayer = null;
    this.emit();
  }

  clearAll(): void {
    this.stop();
    for (const l of this.layers) {
      l.events = [];
      l.muted = false;
    }
    this.emit();
  }

  /** Zaznamená právě zahraný úder do aktuálně nahrávané vrstvy. */
  captureHit(kind: LooperEventKind, velocity = 0.88): void {
    if (!this.playing || this.recordingLayer === null) return;
    const dur = this.loopDurationMs;
    const elapsed = (performance.now() - this.loopStartMs) % dur;
    const rawPos = elapsed / dur;
    // Jemná 1/16 kvantizace, aby smyčka držela perfektní groove
    const gridSteps = this.bars * 16;
    const snapped = Math.round(rawPos * gridSteps) / gridSteps;
    const pos01 = snapped >= 1 ? 0 : Math.max(0, snapped);

    const layer = this.layers[this.recordingLayer]!;
    // Zamez duplicitě na stejném kroku a stejném tónu
    const dup = layer.events.some((e) => e.kind === kind && Math.abs(e.pos01 - pos01) < 0.004);
    if (!dup) {
      layer.events.push({ pos01, kind, velocity });
      layer.events.sort((a, b) => a.pos01 - b.pos01);
      this.emit();
    }
  }

  stop(): void {
    this.playing = false;
    this.recordingLayer = null;
    this.progress01 = 0;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.emit();
  }

  /**
   * Vyrenderuje všechny aktivní vrstvy smyčky (2 opakování + dozvuk) do 16bit PCM .wav souboru.
   */
  exportWavBlob(concertPitchHz: ConcertPitchHz = 440): Blob | null {
    const activeEvents = this.layers
      .filter((l) => !l.muted)
      .flatMap((l) => l.events);
    if (activeEvents.length === 0) return null;

    const sampleRate = 44100;
    const loopSec = this.loopDurationMs / 1000;
    const repeats = 2;
    const tailSec = 2.6;
    const totalSec = loopSec * repeats + tailSec;
    const numSamples = Math.floor(totalSec * sampleRate);
    const mixL = new Float32Array(numSamples);
    const mixR = new Float32Array(numSamples);

    for (let rep = 0; rep < repeats; rep += 1) {
      for (const ev of activeEvents) {
        const startIdx = Math.floor((rep * loopSec + ev.pos01 * loopSec) * sampleRate);
        if (ev.kind === 'slap') {
          const len = Math.min(Math.floor(0.08 * sampleRate), numSamples - startIdx);
          for (let i = 0; i < len; i += 1) {
            const t = i / sampleRate;
            const env = Math.exp(-t * 48) * 0.25 * ev.velocity;
            const val = Math.sin(2 * Math.PI * (340 - t * 2200) * t) * env;
            mixL[startIdx + i]! += val;
            mixR[startIdx + i]! += val;
          }
        } else {
          const f = freqForToken(ev.kind, concertPitchHz);
          const durSec = 2.4;
          const len = Math.min(Math.floor(durSec * sampleRate), numSamples - startIdx);
          for (let i = 0; i < len; i += 1) {
            const t = i / sampleRate;
            const atk = Math.min(1, t / 0.008);
            const env1 = atk * Math.exp(-t * 1.45);
            const env2 = atk * Math.exp(-t * 2.4);
            const env3 = atk * Math.exp(-t * 6.5);
            const sample =
              (0.32 * Math.sin(2 * Math.PI * f * t) * env1 +
                0.12 * Math.sin(2 * Math.PI * f * 2.001 * t) * env2 +
                0.03 * Math.sin(2 * Math.PI * f * 2.756 * t) * env3) *
              ev.velocity;
            mixL[startIdx + i]! += sample;
            mixR[startIdx + i]! += sample;
          }
        }
      }
    }

    // Soft-limit na -1 dBFS (0.891)
    const ceiling = 0.891;
    const pcm = new Int16Array(numSamples * 2);
    for (let i = 0; i < numSamples; i += 1) {
      const l = Math.max(-ceiling, Math.min(ceiling, Math.tanh(mixL[i]!) * ceiling));
      const r = Math.max(-ceiling, Math.min(ceiling, Math.tanh(mixR[i]!) * ceiling));
      pcm[i * 2] = Math.round(l * 32767);
      pcm[i * 2 + 1] = Math.round(r * 32767);
    }

    const wavBuf = new ArrayBuffer(44 + pcm.byteLength);
    const view = new DataView(wavBuf);
    const writeStr = (off: number, s: string) => {
      for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + pcm.byteLength, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 2, true); // Stereo
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, pcm.byteLength, true);
    new Uint8Array(wavBuf, 44).set(new Uint8Array(pcm.buffer));

    return new Blob([wavBuf], { type: 'audio/wav' });
  }

  private startLoop(recordLayer: 0 | 1 | 2 | null): void {
    this.playing = true;
    this.recordingLayer = recordLayer;
    this.loopStartMs = performance.now();
    this.prevPos01 = -0.001;
    this.progress01 = 0;
    this.emit();

    const tick = () => {
      if (!this.playing) return;
      const dur = this.loopDurationMs;
      const pos01 = ((performance.now() - this.loopStartMs) % dur) / dur;
      const wrapped = pos01 < this.prevPos01;

      for (const layer of this.layers) {
        if (layer.muted || layer.events.length === 0) continue;
        for (const ev of layer.events) {
          const hit = wrapped
            ? ev.pos01 > this.prevPos01 || ev.pos01 <= pos01
            : ev.pos01 > this.prevPos01 && ev.pos01 <= pos01;
          if (hit) {
            this.onPlayHit(ev.kind, ev.velocity);
          }
        }
      }

      this.prevPos01 = pos01;
      if (Math.abs(pos01 - this.progress01) > 0.015 || wrapped) {
        this.progress01 = pos01;
        this.emit();
      }
      this.rafId = window.requestAnimationFrame(tick);
    };

    this.rafId = window.requestAnimationFrame(tick);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const fn of this.listeners) fn(snap);
  }
}
