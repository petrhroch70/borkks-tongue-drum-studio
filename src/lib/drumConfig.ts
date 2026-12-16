export type NoteToken =
  | '3.' | '4.' | '5.' | '6.' | '7.'
  | '1'  | '2'  | '3'  | '4'  | '5'  | '6'  | '7'
  | '1°' | '2°' | '3°';

export interface TongueSpec {
  token: NoteToken;
  pitch: string;
  czNote: string;
  freq: number;
  octave: 'low' | 'mid' | 'high';
  isCenter?: boolean;
  angleDeg: number;
  scale: number;
}

export const SHAMANN_15_TONGUES: TongueSpec[] = [
  { token: '3.', pitch: 'E3', czNote: 'E3', freq: 164.81, octave: 'low', isCenter: true, angleDeg: 0, scale: 1.0 },
  { token: '4.', pitch: 'F3', czNote: 'F3', freq: 174.61, octave: 'low', angleDeg: -167, scale: 1.06 },
  { token: '5.', pitch: 'G3', czNote: 'G3', freq: 196.00, octave: 'low', angleDeg: 167, scale: 1.04 },
  { token: '6.', pitch: 'A3', czNote: 'A3', freq: 220.00, octave: 'low', angleDeg: -141, scale: 1.01 },
  { token: '7.', pitch: 'B3', czNote: 'H3', freq: 246.94, octave: 'low', angleDeg: 141, scale: 0.98 },
  { token: '1',  pitch: 'C4', czNote: 'C4', freq: 261.63, octave: 'mid', angleDeg: -115, scale: 0.95 },
  { token: '2',  pitch: 'D4', czNote: 'D4', freq: 293.66, octave: 'mid', angleDeg: 115, scale: 0.92 },
  { token: '3',  pitch: 'E4', czNote: 'E4', freq: 329.63, octave: 'mid', angleDeg: -90,  scale: 0.89 },
  { token: '4',  pitch: 'F4', czNote: 'F4', freq: 349.23, octave: 'mid', angleDeg: 90,   scale: 0.86 },
  { token: '5',  pitch: 'G4', czNote: 'G4', freq: 392.00, octave: 'mid', angleDeg: -64,  scale: 0.83 },
  { token: '6',  pitch: 'A4', czNote: 'A4', freq: 440.00, octave: 'mid', angleDeg: 64,   scale: 0.80 },
  { token: '7',  pitch: 'B4', czNote: 'H4', freq: 493.88, octave: 'mid', angleDeg: -38,  scale: 0.77 },
  { token: '1°', pitch: 'C5', czNote: 'C5', freq: 523.25, octave: 'high', angleDeg: 38,  scale: 0.74 },
  { token: '2°', pitch: 'D5', czNote: 'D5', freq: 587.33, octave: 'high', angleDeg: -13, scale: 0.71 },
  { token: '3°', pitch: 'E5', czNote: 'E5', freq: 659.25, octave: 'high', angleDeg: 13,  scale: 0.68 }
];

export const VALID_TOKENS = new Set<string>(SHAMANN_15_TONGUES.map((t) => t.token));

export const TONGUE_BY_TOKEN: Record<NoteToken, TongueSpec> = Object.fromEntries(
  SHAMANN_15_TONGUES.map((t) => [t.token, t])
) as Record<NoteToken, TongueSpec>;
