import type { NoteToken } from '../../lib/drumConfig';
import type { CurriculumEvent } from './curriculumLibrary';

export type PatternMood = 'zen' | 'cinematic' | 'zigzag' | 'chords';

export interface GeneratedGroove {
  id: string;
  mood: PatternMood;
  keyLabel: 'C dur' | 'A moll';
  bpm: number;
  events: CurriculumEvent[];
}

const ZEN_POOL: readonly NoteToken[] = ['3.', '5.', '1', '3', '5', '1°', '2°', '3°'];
const CINEMATIC_POOL: readonly NoteToken[] = ['3.', '6.', '7.', '1', '3', '5', '6', '1°', '3°'];
const LEFT_TONGUES: readonly NoteToken[] = ['6.', '1', '3', '5', '7', '2°'];
const RIGHT_TONGUES: readonly NoteToken[] = ['5.', '2', '4', '6', '1°', '3°'];
const CHORD_PAIRS: ReadonlyArray<[NoteToken, NoteToken]> = [
  ['3.', '3'],
  ['6.', '6'],
  ['4.', '4'],
  ['5.', '5'],
  ['1', '1°'],
  ['3.', '1°'],
  ['6.', '1°'],
  ['5.', '2°'],
];

/**
 * Hudební generátor smysluplných motivů pro Shamann 14″ (inspirace DrumFlow).
 * Místo náhodného šumu skládá motivy A–B–A' s plynulým krokem a jasným rozvedením na tóniku.
 */
export function generateMusicalGroove(
  mood: PatternMood,
  seed: number = Date.now()
): GeneratedGroove {
  let s = (seed ^ 0x9e3779b9) >>> 0;
  const next = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)]!;

  const events: CurriculumEvent[] = [];

  if (mood === 'zen') {
    const motif: NoteToken[] = [pick(['3.', '1']), pick(ZEN_POOL), pick(ZEN_POOL), pick(['5', '1°'])];
    for (const t of motif) events.push({ tokens: [t], duration: 1.5 });
    for (const t of [...motif].reverse()) events.push({ tokens: [t], duration: 1.5 });
    events.push({ tokens: ['3.', '1°'], duration: 3 });
    return {
      id: `groove-zen-${seed.toString(36)}`,
      mood,
      keyLabel: 'C dur',
      bpm: 74,
      events,
    };
  }

  if (mood === 'cinematic') {
    const phraseA: NoteToken[] = ['6.', pick(CINEMATIC_POOL), pick(CINEMATIC_POOL), '3'];
    const phraseB: NoteToken[] = ['4.', pick(CINEMATIC_POOL), '5', '7'];
    phraseA.forEach((t, i) => events.push({ tokens: [t], duration: i === 0 ? 1.5 : 0.75 }));
    phraseB.forEach((t, i) => events.push({ tokens: [t], duration: i === 3 ? 1.5 : 0.75 }));
    phraseA.forEach((t) => events.push({ tokens: [t], duration: 1 }));
    events.push({ tokens: ['6.', '3'], duration: 3 });
    return {
      id: `groove-cinematic-${seed.toString(36)}`,
      mood,
      keyLabel: 'A moll',
      bpm: 86,
      events,
    };
  }

  if (mood === 'zigzag') {
    // Cik-cak L/P motorický groove
    for (let i = 0; i < 6; i += 1) {
      const idx = Math.min(LEFT_TONGUES.length - 1, Math.floor(next() * 4) + (i > 2 ? 2 : 0));
      events.push({ tokens: [LEFT_TONGUES[idx]!], duration: 0.5 });
      events.push({ tokens: [RIGHT_TONGUES[idx]!], duration: 0.5 });
    }
    events.push({ tokens: ['3.'], duration: 1 });
    events.push({ tokens: ['1°'], duration: 2 });
    return {
      id: `groove-zigzag-${seed.toString(36)}`,
      mood,
      keyLabel: 'C dur',
      bpm: 102,
      events,
    };
  }

  // 'chords' — harmonické souzvuky oběma paličkami
  const chosen = [pick(CHORD_PAIRS), pick(CHORD_PAIRS), pick(CHORD_PAIRS), pick(CHORD_PAIRS)];
  for (const pair of chosen) {
    events.push({ tokens: [...pair], duration: 2 });
    events.push({ tokens: [pair[0]], duration: 0.5 });
    events.push({ tokens: [pair[1]], duration: 0.5 });
    events.push({ tokens: [pair[0]], duration: 1 });
  }
  events.push({ tokens: ['1', '1°'], duration: 3 });

  return {
    id: `groove-chords-${seed.toString(36)}`,
    mood,
    keyLabel: 'C dur',
    bpm: 84,
    events,
  };
}
