export type AmbientBackingId = 'off' | 'rain-pad' | 'cosmic' | 'shaman' | 'lofi';
export type AmbientKeyMode = 'C' | 'Am';

/**
 * 100 % offline procedurální doprovodný modul pro tongue drum (inspirace Simply Piano / BBS).
 * Připojuje se před master limiter (−1 dB). Při 'off' je zcela odpojen (True-Bypass, 0 CPU).
 */
export class AmbientBackingEngine {
  private ctx: AudioContext | null = null;
  private destination: AudioNode | null = null;
  private bus: GainNode | null = null;

  private activeId: AmbientBackingId = 'off';
  private keyMode: AmbientKeyMode = 'C';
  private volume = 0.32;
  private bpm = 88;

  private stopCallbacks: Array<() => void> = [];
  private grooveTimer: number | null = null;
  private stepIdx = 0;

  attach(ctx: AudioContext, destination: AudioNode): void {
    this.ctx = ctx;
    this.destination = destination;
    if (!this.bus) {
      this.bus = ctx.createGain();
      this.bus.gain.value = 0;
      this.bus.connect(destination);
    }
    if (this.activeId !== 'off') {
      this.restartActive();
    }
  }

  get state(): { id: AmbientBackingId; keyMode: AmbientKeyMode; volume: number; bpm: number } {
    return { id: this.activeId, keyMode: this.keyMode, volume: this.volume, bpm: this.bpm };
  }

  setMode(id: AmbientBackingId): void {
    if (id === this.activeId) return;
    this.activeId = id;
    this.restartActive();
  }

  setKeyMode(keyMode: AmbientKeyMode): void {
    if (keyMode === this.keyMode) return;
    this.keyMode = keyMode;
    if (this.activeId === 'rain-pad' || this.activeId === 'cosmic') {
      this.restartActive();
    }
  }

  setBpm(bpm: number): void {
    const safe = Math.max(50, Math.min(160, Math.round(bpm)));
    if (safe === this.bpm) return;
    this.bpm = safe;
    if (this.activeId === 'shaman' || this.activeId === 'lofi') {
      this.restartActive();
    }
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(0.85, vol));
    if (this.bus && this.ctx && this.activeId !== 'off') {
      this.bus.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  stop(): void {
    this.activeId = 'off';
    this.teardownSources();
  }

  dispose(): void {
    this.stop();
    try {
      this.bus?.disconnect();
    } catch {
      // ignore
    }
    this.bus = null;
    this.ctx = null;
    this.destination = null;
  }

  private teardownSources(): void {
    if (this.grooveTimer !== null) {
      window.clearInterval(this.grooveTimer);
      this.grooveTimer = null;
    }
    for (const fn of this.stopCallbacks) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    this.stopCallbacks = [];
    if (this.bus && this.ctx) {
      this.bus.gain.cancelScheduledValues(this.ctx.currentTime);
      this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  private restartActive(): void {
    this.teardownSources();
    if (this.activeId === 'off' || !this.ctx || !this.bus || !this.destination) return;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    this.bus.gain.cancelScheduledValues(now);
    this.bus.gain.setValueAtTime(0.0001, now);
    this.bus.gain.linearRampToValueAtTime(this.volume, now + 0.45);

    if (this.activeId === 'rain-pad') {
      this.startRainAndPad(ctx, this.bus);
    } else if (this.activeId === 'cosmic') {
      this.startCosmicDrone(ctx, this.bus);
    } else if (this.activeId === 'shaman') {
      this.startShamanGroove(ctx, this.bus);
    } else if (this.activeId === 'lofi') {
      this.startLofiBeat(ctx, this.bus);
    }
  }

  private createLoopNoiseBuffer(ctx: AudioContext, seconds = 2.5): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 42071;
    const next = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 0xffffffff) * 2 - 1;
    };
    for (let ch = 0; ch < 2; ch += 1) {
      const data = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = next();
        // Pinkish soft rain spectrum
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.02) * 0.65;
      }
    }
    return buf;
  }

  private startRainAndPad(ctx: AudioContext, out: GainNode): void {
    const now = ctx.currentTime;
    // 1. Soft forest rain
    const noise = ctx.createBufferSource();
    noise.buffer = this.createLoopNoiseBuffer(ctx, 3);
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 0.6;
    const nGain = ctx.createGain();
    nGain.gain.value = 0.24;
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(out);
    noise.start(now);

    // 2. Warm harmonic drone (C2+G2+C3 or A1+E2+A2)
    const freqs = this.keyMode === 'C' ? [130.81, 196.0, 261.63] : [110.0, 164.81, 220.0];
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    lp.connect(out);

    const oscs: OscillatorNode[] = [];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      g.gain.value = idx === 0 ? 0.22 : 0.09;
      osc.connect(g);
      g.connect(lp);
      osc.start(now);
      oscs.push(osc);
    });

    this.stopCallbacks.push(() => {
      try {
        noise.stop();
        noise.disconnect();
        bp.disconnect();
        nGain.disconnect();
        oscs.forEach((o) => {
          o.stop();
          o.disconnect();
        });
        lp.disconnect();
      } catch {
        // ignore
      }
    });
  }

  private startCosmicDrone(ctx: AudioContext, out: GainNode): void {
    const now = ctx.currentTime;
    const baseFreqs =
      this.keyMode === 'C' ? [65.41, 130.81, 196.0, 329.63] : [55.0, 110.0, 164.81, 261.63];

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 1.4;
    lp.connect(out);

    // Slow breathing LFO on filter cutoff
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.11;
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);
    lfo.start(now);

    const oscs: OscillatorNode[] = [];
    baseFreqs.forEach((f, i) => {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.value = f;
      o2.frequency.value = f * 1.004;
      g.gain.value = i < 2 ? 0.16 : 0.06;
      o1.connect(g);
      o2.connect(g);
      g.connect(lp);
      o1.start(now);
      o2.start(now);
      oscs.push(o1, o2);
    });

    this.stopCallbacks.push(() => {
      try {
        lfo.stop();
        lfo.disconnect();
        lfoGain.disconnect();
        oscs.forEach((o) => {
          o.stop();
          o.disconnect();
        });
        lp.disconnect();
      } catch {
        // ignore
      }
    });
  }

  private startShamanGroove(ctx: AudioContext, out: GainNode): void {
    this.stepIdx = 0;
    const eighthMs = Math.max(140, Math.round(30000 / this.bpm));
    const noiseBuf = this.createLoopNoiseBuffer(ctx, 0.25);

    const playStep = () => {
      if (this.activeId !== 'shaman' || !this.ctx || !this.bus) return;
      const now = ctx.currentTime;
      const s = this.stepIdx % 8;
      this.stepIdx += 1;

      // Deep warm frame drum on beats 0, 3, 4 (organic pulse)
      if (s === 0 || s === 3 || s === 4) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        g.gain.value = 0;
        osc.type = 'sine';
        const isAccent = s === 0;
        osc.frequency.setValueAtTime(isAccent ? 102 : 86, now);
        osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(isAccent ? 0.42 : 0.24, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.28);
      }

      // Soft wooden shaker on every 8th
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3400;
      const sg = ctx.createGain();
      sg.gain.value = 0;
      const lvl = s % 2 === 0 ? 0.14 : 0.08;
      sg.gain.setValueAtTime(0.0001, now);
      sg.gain.linearRampToValueAtTime(lvl, now + 0.005);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      src.connect(hp);
      hp.connect(sg);
      sg.connect(out);
      src.start(now);
      src.stop(now + 0.07);
    };

    playStep();
    this.grooveTimer = window.setInterval(playStep, eighthMs);
  }

  private startLofiBeat(ctx: AudioContext, out: GainNode): void {
    this.stepIdx = 0;
    const eighthMs = Math.max(140, Math.round(30000 / this.bpm));
    const noiseBuf = this.createLoopNoiseBuffer(ctx, 0.25);

    const playStep = () => {
      if (this.activeId !== 'lofi' || !this.ctx || !this.bus) return;
      const now = ctx.currentTime;
      const s = this.stepIdx % 8;
      this.stepIdx += 1;

      // Soft lo-fi kick on 0 and 5
      if (s === 0 || s === 5) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        g.gain.value = 0;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, now);
        osc.frequency.exponentialRampToValueAtTime(44, now + 0.12);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.46, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.24);
      }

      // Soft brushed snare/rim on 2 and 6
      if (s === 2 || s === 6) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1400;
        bp.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.value = 0;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
        src.connect(bp);
        bp.connect(g);
        g.connect(out);
        src.start(now);
        src.stop(now + 0.13);
      }

      // Gentle hi-hat pulse
      const hat = ctx.createBufferSource();
      hat.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5800;
      const hg = ctx.createGain();
      hg.gain.value = 0;
      hg.gain.setValueAtTime(0.0001, now);
      hg.gain.linearRampToValueAtTime(s % 2 === 0 ? 0.1 : 0.05, now + 0.003);
      hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.04);
      hat.connect(hp);
      hp.connect(hg);
      hg.connect(out);
      hat.start(now);
      hat.stop(now + 0.05);
    };

    playStep();
    this.grooveTimer = window.setInterval(playStep, eighthMs);
  }
}
