/**
 * Sekvencer skladby (bez DOM): odpočet, automatické kroky, krokový režim,
 * smyčka a tempo. Zvuk a vykreslení obstarává volající přes handlery.
 */
import { buildTimeline, type TempoSegment, type TimelineStep } from './timeline.mjs';

export interface PlayerNote {
  note: string;
  duration: number;
}

export interface StepInfo {
  /** Index právě zahrávané noty. */
  idx: number;
  note: string;
  durationMs: number;
  /** Je to „první doba“ (každý čtvrtý krok) – pro akcent metronomu. */
  accent: boolean;
  /** Tempo (BPM, bez vlivu rychlosti přehrávání) platné při tomto úderu – u skladeb s mapou tempa. */
  bpm: number;
}

export interface PlayerHandlers {
  /** 4, 3, 2, 1 během odpočtu; null po jeho skončení. */
  onCountIn?: (n: number | null) => void;
  onStep?: (info: StepInfo) => void;
  /** Skladba dohrána (jen bez smyčky). */
  onFinish?: () => void;
  /** Změna stavu přehrávání/odpočtu. */
  onStateChange?: () => void;
}

export type AdvanceResult = { status: 'next' | 'wrap' | 'done'; idx: number };

export class Player {
  notes: PlayerNote[] = [];
  bpm = 100;
  speed = 1;
  loop = true;
  /** Ukazatel: při přehrávání další nota k zahrání, v krokovém režimu očekávaná nota. */
  idx = 0;
  playing = false;
  countingIn = false;

  private steps: TimelineStep[] = [];
  private timer: number | null = null;
  private handlers: PlayerHandlers;

  constructor(handlers: PlayerHandlers = {}) {
    this.handlers = handlers;
  }

  get busy(): boolean {
    return this.playing || this.countingIn;
  }

  setSong(notes: PlayerNote[], bpm: number, tempoMap?: TempoSegment[]): void {
    this.stop();
    this.notes = notes;
    this.bpm = bpm;
    this.steps = buildTimeline(notes, tempoMap, bpm).steps;
    this.idx = 0;
  }

  /** Délka jedné doby v sekundách při aktuálním tempu. */
  beatSec(): number {
    return 60 / (this.bpm * this.speed);
  }

  /** Trvání kroku v ms: respektuje mapu tempa (integruje přes úseky) a rychlost přehrávání. */
  stepMs(i: number): number {
    const st = this.steps[i];
    if (st) return (st.seconds * 1000) / this.speed;
    const n = this.notes[i];
    return n ? n.duration * this.beatSec() * 1000 : 0;
  }

  /** Spustí 4dobý odpočet a potom automatické přehrávání od ukazatele. */
  start(): void {
    if (this.busy || this.notes.length === 0) return;
    if (this.idx >= this.notes.length) this.idx = 0;
    this.countingIn = true;
    this.handlers.onStateChange?.();

    const beatMs = Math.min(750, Math.max(420, this.beatSec() * 1000));
    let count = 4;
    const t0 = performance.now();
    let tickNo = 0;

    const tick = () => {
      if (!this.countingIn) return;
      if (count > 0) {
        this.handlers.onCountIn?.(count);
        count--;
        tickNo++;
        this.schedule(t0 + tickNo * beatMs, tick);
      } else {
        this.countingIn = false;
        this.playing = true;
        this.handlers.onCountIn?.(null);
        this.handlers.onStateChange?.();
        this.runStep(performance.now());
      }
    };
    tick();
  }

  /** Zastaví přehrávání/odpočet, ukazatel zůstává (pauza). */
  stop(): void {
    const was = this.busy;
    this.playing = false;
    this.countingIn = false;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (was) {
      this.handlers.onCountIn?.(null);
      this.handlers.onStateChange?.();
    }
  }

  /** Zastaví a vrátí na začátek. */
  reset(): void {
    this.stop();
    this.idx = 0;
  }

  private schedule(targetTime: number, fn: () => void): void {
    const delay = Math.max(0, targetTime - performance.now());
    this.timer = window.setTimeout(fn, delay);
  }

  private runStep(at: number): void {
    if (!this.playing) return;

    if (this.idx >= this.notes.length) {
      if (this.loop) {
        this.idx = 0;
      } else {
        this.stop();
        this.idx = 0;
        this.handlers.onFinish?.();
        return;
      }
    }

    const i = this.idx;
    const item = this.notes[i];
    const ms = this.stepMs(i);
    this.handlers.onStep?.({ idx: i, note: item.note, durationMs: ms, accent: i % 4 === 0, bpm: this.steps[i]?.bpm ?? this.bpm });
    this.idx++;
    this.schedule(at + ms, () => this.runStep(at + ms));
  }

  // ---- krokový režim (mikrofon / na cesty) ----

  enterStep(start = 0): void {
    this.stop();
    this.idx = start >= 0 && start < this.notes.length ? start : 0;
  }

  get expected(): PlayerNote | undefined {
    return this.notes[this.idx];
  }

  advanceStep(): AdvanceResult {
    this.idx++;
    if (this.idx >= this.notes.length) {
      if (this.loop) {
        this.idx = 0;
        return { status: 'wrap', idx: 0 };
      }
      this.idx = 0;
      return { status: 'done', idx: 0 };
    }
    return { status: 'next', idx: this.idx };
  }
}
