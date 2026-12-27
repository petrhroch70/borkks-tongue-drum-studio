import { describe, expect, it } from 'vitest';
import type { Song } from '../../lib/songs';
import {
  buildScheduledNotes,
  computeAccuracyPercent,
  computeSessionXp,
  gradeTimingDelta,
  scoreForGrade,
  starsForAccuracy,
} from '../learn/LearnEngine';

const SAMPLE_SONG: Song = {
  slug: 'test-tempo-map',
  title: 'Test Tempo',
  artist: 'Unit',
  category: 'hry',
  difficulty: 1,
  key: 'C dur',
  bpm: 60,
  youtubeId: '',
  youtubeSearch: '',
  chapters: [],
  tip: 'Tip',
  tempoMap: [
    { beat: 0, bpm: 60 },
    { beat: 2, bpm: 120 },
  ],
  notes: [
    { note: '1', duration: 2 },
    { note: '3', duration: 2 },
    { note: '5', duration: 1 },
  ],
};

describe('LearnEngine scheduling, grading, and scoring', () => {
  it('integrates tempoMap segments accurately into note start times', () => {
    const sched = buildScheduledNotes(SAMPLE_SONG);
    expect(sched.notes).toHaveLength(3);
    expect(sched.notes[0]!.startSec).toBeCloseTo(0, 4);
    // First 2 beats at 60 BPM = 2.0s
    expect(sched.notes[1]!.startSec).toBeCloseTo(2.0, 4);
    // Next 2 beats at 120 BPM = 1.0s -> third note starts at 3.0s
    expect(sched.notes[2]!.startSec).toBeCloseTo(3.0, 4);
    expect(sched.totalSec).toBeCloseTo(3.5, 4);
  });

  it('grades timing windows and scales score with combo multiplier', () => {
    expect(gradeTimingDelta(0.05)).toBe('perfect');
    expect(gradeTimingDelta(0.15)).toBe('great');
    expect(gradeTimingDelta(0.28)).toBe('good');
    expect(gradeTimingDelta(0.45)).toBe('miss');

    expect(scoreForGrade('perfect', 1)).toBe(100);
    expect(scoreForGrade('perfect', 5)).toBe(200);
    expect(scoreForGrade('perfect', 10)).toBe(300);
    expect(scoreForGrade('perfect', 20)).toBe(400);
    expect(scoreForGrade('miss', 25)).toBe(0);
  });

  it('awards 0..3 gold stars and XP cleanly', () => {
    expect(starsForAccuracy(95)).toBe(3);
    expect(starsForAccuracy(80)).toBe(2);
    expect(starsForAccuracy(55)).toBe(1);
    expect(starsForAccuracy(30)).toBe(0);

    const acc = computeAccuracyPercent({
      perfectCount: 8,
      greatCount: 2,
      goodCount: 0,
      totalNotes: 10,
    });
    expect(acc).toBe(97);
    expect(computeSessionXp(97, 20, 'arcade')).toBeGreaterThan(100);
    expect(computeSessionXp(97, 20, 'demo')).toBe(0);
  });
});
