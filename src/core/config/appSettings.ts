import type { NoteToken } from '../../lib/drumConfig';

export type TimbreId = 'mallet' | 'finger' | 'ethereal';
export type ReverbPresetId = 'room' | 'hall' | 'cathedral';
export type LabelMode = 'numbers' | 'notes' | 'both' | 'keys';
export type DrumOrnamentId = 'cyber' | 'voxel' | 'rock' | 'astral';
export type ConcertPitchHz = 440 | 432;

export interface AppSettings {
  masterVolume: number; // 0..1
  timbre: TimbreId;
  reverbEnabled: boolean; // True-Bypass when false
  reverbMix: number; // 0..0.75
  reverbPreset: ReverbPresetId;
  concertPitchHz: ConcertPitchHz;
  mirrored: boolean;
  labelMode: LabelMode;
  ornament: DrumOrnamentId;
  showTooltips: boolean;
  showKeyboardHints: boolean;
  hapticsEnabled: boolean;
  micDeviceId: string;
  micNoiseGate: number; // 0.008..0.06
  micToleranceCents: number; // 30..65
  micLatencyOffsetMs: number; // 0..180
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  masterVolume: 0.85,
  timbre: 'mallet',
  reverbEnabled: true,
  reverbMix: 0.24,
  reverbPreset: 'hall',
  concertPitchHz: 440,
  mirrored: false,
  labelMode: 'numbers',
  ornament: 'cyber',
  showTooltips: true,
  showKeyboardHints: true,
  hapticsEnabled: true,
  micDeviceId: '',
  micNoiseGate: 0.015,
  micToleranceCents: 48,
  micLatencyOffsetMs: 45,
};

export interface AudioInputDeviceOption {
  deviceId: string;
  label: string;
}

/**
 * Ergonomická mapa 15 kláves PC klávesnice respektující levou a pravou stranu bubnu Shamann 14″:
 * - Levá ruka (L jazýčky odspodu nahoru): Z (4.), A (6.), S (1), D (3), F (5), W (7), E (2°)
 * - Palec (Střed): Space (3.)
 * - Pravá ruka (P jazýčky odspodu nahoru): M (5.), L (7.), K (2), J (4), H (6), O (1°), I (3°)
 */
export const KEY_CODE_TO_TOKEN: Readonly<Record<string, NoteToken>> = {
  Space: '3.',
  KeyZ: '4.',
  KeyM: '5.',
  KeyA: '6.',
  KeyL: '7.',
  KeyS: '1',
  KeyK: '2',
  KeyD: '3',
  KeyJ: '4',
  KeyF: '5',
  KeyH: '6',
  KeyW: '7',
  KeyO: '1°',
  KeyE: '2°',
  KeyI: '3°',
};

export const TOKEN_TO_KEY_LABEL: Readonly<Record<NoteToken, string>> = {
  '3.': 'SPACE',
  '4.': 'Z',
  '5.': 'M',
  '6.': 'A',
  '7.': 'L',
  '1': 'S',
  '2': 'K',
  '3': 'D',
  '4': 'J',
  '5': 'F',
  '6': 'H',
  '7': 'W',
  '1°': 'O',
  '2°': 'E',
  '3°': 'I',
};

export function normalizeAppSettings(raw: Partial<AppSettings> | null | undefined): AppSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_APP_SETTINGS };
  return {
    masterVolume:
      typeof raw.masterVolume === 'number' && Number.isFinite(raw.masterVolume)
        ? Math.max(0, Math.min(1, raw.masterVolume))
        : DEFAULT_APP_SETTINGS.masterVolume,
    timbre:
      raw.timbre === 'mallet' || raw.timbre === 'finger' || raw.timbre === 'ethereal'
        ? raw.timbre
        : DEFAULT_APP_SETTINGS.timbre,
    reverbEnabled:
      typeof raw.reverbEnabled === 'boolean'
        ? raw.reverbEnabled
        : DEFAULT_APP_SETTINGS.reverbEnabled,
    reverbMix:
      typeof raw.reverbMix === 'number' && Number.isFinite(raw.reverbMix)
        ? Math.max(0, Math.min(0.75, raw.reverbMix))
        : DEFAULT_APP_SETTINGS.reverbMix,
    reverbPreset:
      raw.reverbPreset === 'room' ||
      raw.reverbPreset === 'hall' ||
      raw.reverbPreset === 'cathedral'
        ? raw.reverbPreset
        : DEFAULT_APP_SETTINGS.reverbPreset,
    concertPitchHz:
      raw.concertPitchHz === 432 || raw.concertPitchHz === 440
        ? raw.concertPitchHz
        : DEFAULT_APP_SETTINGS.concertPitchHz,
    mirrored:
      typeof raw.mirrored === 'boolean' ? raw.mirrored : DEFAULT_APP_SETTINGS.mirrored,
    labelMode:
      raw.labelMode === 'numbers' ||
      raw.labelMode === 'notes' ||
      raw.labelMode === 'both' ||
      raw.labelMode === 'keys'
        ? raw.labelMode
        : DEFAULT_APP_SETTINGS.labelMode,
    ornament:
      raw.ornament === 'cyber' ||
      raw.ornament === 'voxel' ||
      raw.ornament === 'rock' ||
      raw.ornament === 'astral'
        ? raw.ornament
        : DEFAULT_APP_SETTINGS.ornament,
    showTooltips:
      typeof raw.showTooltips === 'boolean'
        ? raw.showTooltips
        : DEFAULT_APP_SETTINGS.showTooltips,
    showKeyboardHints:
      typeof raw.showKeyboardHints === 'boolean'
        ? raw.showKeyboardHints
        : DEFAULT_APP_SETTINGS.showKeyboardHints,
    hapticsEnabled:
      typeof raw.hapticsEnabled === 'boolean'
        ? raw.hapticsEnabled
        : DEFAULT_APP_SETTINGS.hapticsEnabled,
    micDeviceId: typeof raw.micDeviceId === 'string' ? raw.micDeviceId : '',
    micNoiseGate:
      typeof raw.micNoiseGate === 'number' && Number.isFinite(raw.micNoiseGate)
        ? Math.max(0.006, Math.min(0.06, raw.micNoiseGate))
        : DEFAULT_APP_SETTINGS.micNoiseGate,
    micToleranceCents:
      typeof raw.micToleranceCents === 'number' && Number.isFinite(raw.micToleranceCents)
        ? Math.max(25, Math.min(70, Math.round(raw.micToleranceCents)))
        : DEFAULT_APP_SETTINGS.micToleranceCents,
    micLatencyOffsetMs:
      typeof raw.micLatencyOffsetMs === 'number' && Number.isFinite(raw.micLatencyOffsetMs)
        ? Math.max(0, Math.min(180, Math.round(raw.micLatencyOffsetMs)))
        : DEFAULT_APP_SETTINGS.micLatencyOffsetMs,
  };
}
