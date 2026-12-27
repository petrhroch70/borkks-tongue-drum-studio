import { SHAMANN_15_TONGUES, type NoteToken } from '../../lib/drumConfig';
import {
  AmbientBackingEngine,
  type AmbientBackingId,
  type AmbientKeyMode,
} from '../audio/AmbientBackingEngine';
import { CustomSampleBank } from '../audio/CustomSampleBank';
import { GrooveLooper, type LooperSnapshot } from '../audio/GrooveLooper';
import { TongueDrumEngine } from '../audio/TongueDrumEngine';
import {
  DEFAULT_APP_SETTINGS,
  normalizeAppSettings,
  type AppSettings,
  type AudioInputDeviceOption,
} from '../config/appSettings';
import {
  listMicrophoneInputs,
  MicPitchEngine,
  type MicPitchDetection,
  type MicStatus,
} from '../pitch/MicPitchEngine';
import { storageAdapter } from '../storage/StorageAdapter';

export type HitSource = 'pointer' | 'keyboard' | 'mic' | 'demo';

export interface DrumHitEvent {
  token: NoteToken;
  velocity: number;
  source: HitSource;
  timestamp: number;
}

export interface RuntimeSnapshot {
  audioUnlocked: boolean;
  micStatus: MicStatus;
  micLevel: number;
  micHeard: MicPitchDetection | null;
  customSampleTokens: NoteToken[];
  ambientMode: AmbientBackingId;
  ambientKey: AmbientKeyMode;
  ambientVolume: number;
  looper: LooperSnapshot;
  settings: AppSettings;
}

type SnapshotListener = (snap: RuntimeSnapshot) => void;
type HitListener = (evt: DrumHitEvent) => void;

const SETTINGS_NS = 'settings';
const SETTINGS_KEY = 'v2';

export class DrumStudioRuntime {
  readonly audio = new TongueDrumEngine();
  readonly ambient = new AmbientBackingEngine();
  readonly looper: GrooveLooper;
  readonly customSamples = new CustomSampleBank();
  readonly storage = storageAdapter;

  private mic: MicPitchEngine;
  private settings: AppSettings;
  private audioUnlocked = false;
  private micStatus: MicStatus = 'idle';
  private micLevel = 0;
  private micHeard: MicPitchDetection | null = null;
  private expectedTokenGetter: (() => NoteToken | undefined) | null = null;

  private snapshotListeners = new Set<SnapshotListener>();
  private hitListeners = new Set<HitListener>();

  constructor() {
    const saved = this.storage.get<Partial<AppSettings>>(SETTINGS_NS, SETTINGS_KEY);
    this.settings = normalizeAppSettings(saved);
    this.audio.setSampleOverlay(this.customSamples);
    this.looper = new GrooveLooper((kind, vel) => {
      if (kind === 'slap') {
        this.audio.playShellSlap(vel);
      } else {
        this.audio.playToken(kind, vel);
      }
    });
    this.looper.subscribe(() => this.emitSnapshot());
    this.applySettingsToAudio();
    void this.customSamples.hydrate(null).then(() => this.emitSnapshot());

    this.mic = new MicPitchEngine({
      getContext: () => this.audio.audioContext,
      getExpectedToken: () => this.expectedTokenGetter?.(),
      onLevel: (lvl) => {
        if (Math.abs(lvl - this.micLevel) > 0.015 || (lvl === 0 && this.micLevel !== 0)) {
          this.micLevel = lvl;
          this.emitSnapshot();
        }
      },
      onHeard: (det) => {
        const prev = this.micHeard;
        if (
          det?.token !== prev?.token ||
          Math.abs((det?.cents ?? 0) - (prev?.cents ?? 0)) > 4
        ) {
          this.micHeard = det;
          this.emitSnapshot();
        }
      },
      onHit: (det) => {
        this.emitHit({
          token: det.token,
          velocity: 0.9,
          source: 'mic',
          timestamp: performance.now(),
        });
      },
    });
    this.applySettingsToMic();
  }

  getSnapshot(): RuntimeSnapshot {
    const amb = this.ambient.state;
    return {
      audioUnlocked: this.audioUnlocked,
      micStatus: this.micStatus,
      micLevel: this.micLevel,
      micHeard: this.micHeard,
      customSampleTokens: this.customSamples.listLoadedTokens(),
      ambientMode: amb.id,
      ambientKey: amb.keyMode,
      ambientVolume: amb.volume,
      looper: this.looper.getSnapshot(),
      settings: { ...this.settings },
    };
  }

  subscribe(listener: SnapshotListener): () => void {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  onHit(listener: HitListener): () => void {
    this.hitListeners.add(listener);
    return () => {
      this.hitListeners.delete(listener);
    };
  }

  setExpectedMicTokenGetter(getter: (() => NoteToken | undefined) | null): void {
    this.expectedTokenGetter = getter;
  }

  async unlockAudio(): Promise<boolean> {
    const ok = await this.audio.unlock();
    if (ok && this.audio.audioContext) {
      if (this.audio.masterInputNode) {
        this.ambient.attach(this.audio.audioContext, this.audio.masterInputNode);
      }
      await this.customSamples.hydrate(this.audio.audioContext);
    }
    if (ok !== this.audioUnlocked) {
      this.audioUnlocked = ok;
      this.emitSnapshot();
    }
    return ok;
  }

  async setAmbientMode(mode: AmbientBackingId): Promise<void> {
    if (mode !== 'off') {
      await this.unlockAudio();
    }
    this.ambient.setMode(mode);
    this.emitSnapshot();
  }

  setAmbientKey(key: AmbientKeyMode): void {
    this.ambient.setKeyMode(key);
    this.emitSnapshot();
  }

  setAmbientBpm(bpm: number): void {
    this.ambient.setBpm(bpm);
  }

  setAmbientVolume(vol: number): void {
    this.ambient.setVolume(vol);
    this.emitSnapshot();
  }

  playShellSlap(velocity = 0.85): void {
    this.audio.playShellSlap(velocity);
    this.looper.captureHit('slap', velocity);
    this.triggerHaptic(8);
  }

  exportLooperWav(): Blob | null {
    return this.looper.exportWavBlob(this.settings.concertPitchHz);
  }

  private triggerHaptic(ms: number): void {
    if (!this.settings.hapticsEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(ms);
      } catch {
        // ignore unsupported browsers
      }
    }
  }

  async importCustomSample(token: NoteToken, bytes: ArrayBuffer): Promise<boolean> {
    await this.unlockAudio();
    const ctx = this.audio.audioContext;
    if (!ctx) return false;
    const ok = await this.customSamples.putSample(token, bytes, ctx);
    if (ok) this.emitSnapshot();
    return ok;
  }

  async clearCustomSamples(): Promise<void> {
    await this.customSamples.clearAll();
    this.emitSnapshot();
  }

  getAllTokens(): readonly NoteToken[] {
    return SHAMANN_15_TONGUES.map((t) => t.token);
  }

  /**
   * Zahraje tón z UI (myš/dotyk/klávesnice/demo) a rozešle událost posluchačům (např. LearnView).
   */
  strikeToken(token: NoteToken, velocity = 0.88, source: HitSource = 'pointer', silent = false): void {
    if (!silent) {
      this.audio.playToken(token, velocity);
      if (!this.audioUnlocked && this.audio.isUnlocked) {
        this.audioUnlocked = true;
        if (this.audio.audioContext && this.audio.masterInputNode) {
          this.ambient.attach(this.audio.audioContext, this.audio.masterInputNode);
        }
        this.emitSnapshot();
      }
    }
    if (source === 'pointer') this.triggerHaptic(12);
    if (source !== 'demo') this.looper.captureHit(token, velocity);
    this.emitHit({
      token,
      velocity,
      source,
      timestamp: performance.now(),
    });
  }

  playMetronome(accent: boolean): void {
    this.audio.playMetronomeClick(accent);
  }

  playUiCue(cue: 'count' | 'go' | 'fanfare'): void {
    this.audio.playUiCue(cue);
  }

  playTestArpeggio(): void {
    void this.unlockAudio();
    this.audio.playTestArpeggio();
  }

  panic(): void {
    this.audio.panic();
    this.ambient.stop();
    this.looper.stop();
    this.emitSnapshot();
  }

  readSpectrum(out: Uint8Array<ArrayBuffer>): boolean {
    return this.audio.readSpectrum(out);
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    this.settings = normalizeAppSettings({ ...this.settings, ...patch });
    this.storage.set(SETTINGS_NS, SETTINGS_KEY, this.settings);
    this.applySettingsToAudio();
    this.applySettingsToMic();
    this.emitSnapshot();
    return { ...this.settings };
  }

  resetSettings(): AppSettings {
    this.settings = { ...DEFAULT_APP_SETTINGS };
    this.storage.set(SETTINGS_NS, SETTINGS_KEY, this.settings);
    this.applySettingsToAudio();
    this.applySettingsToMic();
    this.emitSnapshot();
    return { ...this.settings };
  }

  async startMic(): Promise<MicStatus> {
    await this.unlockAudio();
    this.micStatus = 'starting';
    this.emitSnapshot();
    const status = await this.mic.start();
    this.micStatus = status;
    this.emitSnapshot();
    return status;
  }

  stopMic(): void {
    this.mic.stop();
    this.micStatus = 'idle';
    this.micLevel = 0;
    this.micHeard = null;
    this.emitSnapshot();
  }

  async toggleMic(): Promise<MicStatus> {
    if (this.mic.isActive) {
      this.stopMic();
      return 'idle';
    }
    return this.startMic();
  }

  async enumerateMicrophones(): Promise<AudioInputDeviceOption[]> {
    return listMicrophoneInputs();
  }

  private applySettingsToAudio(): void {
    this.audio.setMasterVolume(this.settings.masterVolume);
    this.audio.setTimbre(this.settings.timbre);
    this.audio.setConcertPitch(this.settings.concertPitchHz);
    this.audio.setReverb(
      this.settings.reverbEnabled,
      this.settings.reverbMix,
      this.settings.reverbPreset
    );
  }

  private applySettingsToMic(): void {
    this.mic.configure({
      deviceId: this.settings.micDeviceId,
      noiseGate: this.settings.micNoiseGate,
      toleranceCents: this.settings.micToleranceCents,
      concertPitchHz: this.settings.concertPitchHz,
    });
  }

  private emitSnapshot(): void {
    const snap = this.getSnapshot();
    for (const fn of this.snapshotListeners) fn(snap);
  }

  private emitHit(evt: DrumHitEvent): void {
    for (const fn of this.hitListeners) fn(evt);
  }
}

let singleton: DrumStudioRuntime | null = null;

export function getDrumRuntime(): DrumStudioRuntime {
  if (!singleton) {
    singleton = new DrumStudioRuntime();
  }
  return singleton;
}
