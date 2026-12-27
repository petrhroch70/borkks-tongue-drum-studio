import type { NoteToken } from '../../lib/drumConfig';
import type { Song } from '../../lib/songs';
import { buildTimeline } from '../../lib/timeline.mjs';

export type HitGrade = 'perfect' | 'great' | 'good' | 'miss';
export type LearnMode = 'arcade' | 'practice' | 'demo' | 'conductor';

export interface ScheduledSongNote {
  index: number;
  note: NoteToken;
  durationBeats: number;
  startBeat: number;
  /** Čas úderu v sekundách od začátku při rychlosti 100 % (s ohledem na tempoMap). */
  startSec: number;
  /** Trvání kroku v sekundách při rychlosti 100 %. */
  durationSec: number;
  bpm: number;
}

export interface LearnSessionResult {
  songSlug: string;
  songTitle: string;
  mode: LearnMode;
  score: number;
  accuracyPercent: number;
  stars: 0 | 1 | 2 | 3;
  maxCombo: number;
  perfectCount: number;
  greatCount: number;
  goodCount: number;
  missCount: number;
  totalNotes: number;
  xpEarned: number;
  isNewRecord: boolean;
  completedAt: number;
  /** Průměrná odchylka v ms (záporná = hráč hrál brzy, kladná = pozdě). */
  avgDeltaMs?: number;
  /** Přesnost levé ruky v % (Melodics styl). */
  leftAccuracy?: number | null;
  /** Přesnost pravé ruky v % (Melodics styl). */
  rightAccuracy?: number | null;
}

export interface SongBestRecord {
  songSlug: string;
  bestAccuracy: number;
  bestScore: number;
  bestCombo: number;
  stars: 0 | 1 | 2 | 3;
  plays: number;
  mastered: boolean;
  updatedAt: number;
}

export function buildScheduledNotes(song: Song): {
  notes: ScheduledSongNote[];
  totalSec: number;
  totalBeats: number;
} {
  const { steps, totalBeats } = buildTimeline(song.notes, song.tempoMap, song.bpm);
  let cursor = 0;
  const notes: ScheduledSongNote[] = song.notes.map((n, index) => {
    const st = steps[index];
    const startSec = cursor;
    const durationSec = st ? st.seconds : (n.duration * 60) / song.bpm;
    cursor += durationSec;
    return {
      index,
      note: n.note,
      durationBeats: n.duration,
      startBeat: st ? st.startBeat : index,
      startSec,
      durationSec,
      bpm: st ? st.bpm : song.bpm,
    };
  });
  return { notes, totalSec: cursor, totalBeats };
}

/**
 * Vyhodnocení přesnosti úderu v Arkádě (v sekundách od ideálního okamžiku).
 * Mírně benevolentnější než pro klávesy, protože hráč může používat i mikrofon s paličkami.
 */
export function gradeTimingDelta(absDeltaSec: number): HitGrade {
  if (absDeltaSec <= 0.11) return 'perfect';
  if (absDeltaSec <= 0.21) return 'great';
  if (absDeltaSec <= 0.34) return 'good';
  return 'miss';
}

export function scoreForGrade(grade: HitGrade, combo: number): number {
  const base =
    grade === 'perfect' ? 100 : grade === 'great' ? 75 : grade === 'good' ? 40 : 0;
  if (base === 0) return 0;
  const mult = combo >= 20 ? 4 : combo >= 10 ? 3 : combo >= 5 ? 2 : 1;
  return base * mult;
}

export function starsForAccuracy(accuracyPercent: number): 0 | 1 | 2 | 3 {
  if (accuracyPercent >= 90) return 3;
  if (accuracyPercent >= 75) return 2;
  if (accuracyPercent >= 50) return 1;
  return 0;
}

export function computeAccuracyPercent(counts: {
  perfectCount: number;
  greatCount: number;
  goodCount: number;
  totalNotes: number;
}): number {
  if (counts.totalNotes <= 0) return 0;
  const weighted =
    counts.perfectCount * 1.0 + counts.greatCount * 0.85 + counts.goodCount * 0.6;
  return Math.max(0, Math.min(100, Math.round((weighted / counts.totalNotes) * 100)));
}

export function computeSessionXp(accuracyPercent: number, totalNotes: number, mode: LearnMode): number {
  if (mode === 'demo') return 0;
  const stars = starsForAccuracy(accuracyPercent);
  const lengthBonus = Math.min(60, Math.round(totalNotes * 1.4));
  const starBonus = stars === 3 ? 90 : stars === 2 ? 55 : stars === 1 ? 30 : 12;
  const modeMult = mode === 'arcade' ? 1.2 : 1.0;
  return Math.round((lengthBonus + starBonus) * modeMult);
}

export interface TimingSample {
  /** Záporná = brzy, kladná = pozdě (v ms). */
  deltaMs: number;
  hand: 'L' | 'P' | 'Střed';
  hit: boolean;
}

export function summarizeTimingAndHands(samples: readonly TimingSample[]): {
  avgDeltaMs: number;
  leftAccuracy: number | null;
  rightAccuracy: number | null;
} {
  const hitDeltas = samples.filter((s) => s.hit).map((s) => s.deltaMs);
  const avgDeltaMs =
    hitDeltas.length > 0
      ? Math.round(hitDeltas.reduce((a, b) => a + b, 0) / hitDeltas.length)
      : 0;

  const left = samples.filter((s) => s.hand === 'L');
  const right = samples.filter((s) => s.hand === 'P');
  const leftAccuracy =
    left.length > 0 ? Math.round((left.filter((s) => s.hit).length / left.length) * 100) : null;
  const rightAccuracy =
    right.length > 0 ? Math.round((right.filter((s) => s.hit).length / right.length) * 100) : null;

  return { avgDeltaMs, leftAccuracy, rightAccuracy };
}
