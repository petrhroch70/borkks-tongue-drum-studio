export type NoteToken =
  | '3.' | '4.' | '5.' | '6.' | '7.'
  | '1'  | '2'  | '3'  | '4'  | '5'  | '6'  | '7'
  | '1°' | '2°' | '3°';

export type Hand = 'L' | 'P' | 'Střed';

export interface TongueSpec {
  token: NoteToken;
  pitch: string;
  /** Český název tónu (B se píše H). */
  czNote: string;
  freq: number;
  octave: 'low' | 'mid' | 'high';
  isCenter?: boolean;
  /** Úhel jazýčku na obvodu bubnu ve stupních (0 = nahoře). */
  angleDeg: number;
  scale: number;
  /** Doporučená ruka při nezrcadlovém rozložení. */
  hand: Hand;
}

/** Shamann 14″, 15 jazýčků C dur, E3–E5, ladění A4 = 440 Hz. */
export const SHAMANN_15_TONGUES: TongueSpec[] = [
  { token: '3.', pitch: 'E3', czNote: 'E3', freq: 164.81, octave: 'low', isCenter: true, angleDeg: 0, scale: 1.0, hand: 'Střed' },
  { token: '4.', pitch: 'F3', czNote: 'F3', freq: 174.61, octave: 'low', angleDeg: -167, scale: 1.06, hand: 'L' },
  { token: '5.', pitch: 'G3', czNote: 'G3', freq: 196.0, octave: 'low', angleDeg: 167, scale: 1.04, hand: 'P' },
  { token: '6.', pitch: 'A3', czNote: 'A3', freq: 220.0, octave: 'low', angleDeg: -141, scale: 1.01, hand: 'L' },
  { token: '7.', pitch: 'B3', czNote: 'H3', freq: 246.94, octave: 'low', angleDeg: 141, scale: 0.98, hand: 'P' },
  { token: '1', pitch: 'C4', czNote: 'C4', freq: 261.63, octave: 'mid', angleDeg: -115, scale: 0.95, hand: 'L' },
  { token: '2', pitch: 'D4', czNote: 'D4', freq: 293.66, octave: 'mid', angleDeg: 115, scale: 0.92, hand: 'P' },
  { token: '3', pitch: 'E4', czNote: 'E4', freq: 329.63, octave: 'mid', angleDeg: -90, scale: 0.89, hand: 'L' },
  { token: '4', pitch: 'F4', czNote: 'F4', freq: 349.23, octave: 'mid', angleDeg: 90, scale: 0.86, hand: 'P' },
  { token: '5', pitch: 'G4', czNote: 'G4', freq: 392.0, octave: 'mid', angleDeg: -64, scale: 0.83, hand: 'L' },
  { token: '6', pitch: 'A4', czNote: 'A4', freq: 440.0, octave: 'mid', angleDeg: 64, scale: 0.8, hand: 'P' },
  { token: '7', pitch: 'B4', czNote: 'H4', freq: 493.88, octave: 'mid', angleDeg: -38, scale: 0.77, hand: 'L' },
  { token: '1°', pitch: 'C5', czNote: 'C5', freq: 523.25, octave: 'high', angleDeg: 38, scale: 0.74, hand: 'P' },
  { token: '2°', pitch: 'D5', czNote: 'D5', freq: 587.33, octave: 'high', angleDeg: -13, scale: 0.71, hand: 'L' },
  { token: '3°', pitch: 'E5', czNote: 'E5', freq: 659.25, octave: 'high', angleDeg: 13, scale: 0.68, hand: 'P' }
];

export const VALID_TOKENS = new Set<string>(SHAMANN_15_TONGUES.map((t) => t.token));

export const TONGUE_BY_TOKEN: Record<NoteToken, TongueSpec> = Object.fromEntries(
  SHAMANN_15_TONGUES.map((t) => [t.token, t])
) as Record<NoteToken, TongueSpec>;

/** Ruka pro daný jazýček; při zrcadlovém rozložení se L a P prohodí. */
export function handFor(token: string, mirrored: boolean): Hand {
  const spec = (TONGUE_BY_TOKEN as Record<string, TongueSpec | undefined>)[token];
  if (!spec || spec.isCenter) return 'Střed';
  if (!mirrored) return spec.hand;
  return spec.hand === 'L' ? 'P' : 'L';
}

/** Rozsah bubnu v Hz (s malou rezervou) pro detekci výšky tónu. */
export const DRUM_MIN_HZ = 140;
export const DRUM_MAX_HZ = 720;
