import { describe, expect, it } from 'vitest';
import { SHAMANN_15_TONGUES } from '../../lib/drumConfig';
import type { Song } from '../../lib/songs';
import {
  createInitialGamificationState,
  getCurrentWeeklyChallenge,
  normalizeDailyState,
} from '../gamification/gamificationEngine';
import { summarizeTimingAndHands } from '../learn/LearnEngine';
import { generateMusicalGroove, type PatternMood } from '../learn/patternGenerator';
import {
  decodeSongFromShareParam,
  encodeSongToShareParam,
} from '../storage/songShareUrl';

const VALID_TOKENS = new Set<string>(SHAMANN_15_TONGUES.map((t) => t.token));

describe('v3.0 Studio Features', () => {
  it('generates valid Shamann 14" grooves for all 4 moods', () => {
    const moods: PatternMood[] = ['zen', 'cinematic', 'zigzag', 'chords'];
    for (const mood of moods) {
      const groove = generateMusicalGroove(mood, 4242);
      expect(groove.events.length).toBeGreaterThanOrEqual(8);
      expect(groove.bpm).toBeGreaterThanOrEqual(60);
      for (const ev of groove.events) {
        expect(ev.tokens.length).toBeGreaterThanOrEqual(1);
        for (const tok of ev.tokens) {
          expect(VALID_TOKENS.has(tok)).toBe(true);
        }
      }
    }
  });

  it('round-trips custom song via ?song= Base64URL share link', () => {
    const sample: Song = {
      slug: 'moje-zkouska',
      title: 'Moje zkouška',
      artist: 'Borkk',
      category: 'hry',
      difficulty: 1,
      key: 'C dur',
      bpm: 92,
      youtubeId: '',
      youtubeSearch: '',
      chapters: [{ time: 0, label: 'Start' }],
      tip: 'Hraj zlehka.',
      notes: [
        { note: '3.', duration: 1 },
        { note: '1', duration: 1 },
        { note: '3', duration: 1 },
        { note: '1°', duration: 2 },
      ],
    };

    const param = encodeSongToShareParam(sample);
    const decoded = decodeSongFromShareParam(param);
    expect(decoded).not.toBeNull();
    expect(decoded?.title).toBe(sample.title);
    expect(decoded?.notes).toEqual(sample.notes);
    expect(decodeSongFromShareParam('invalid!!!')).toBeNull();
  });

  it('summarizes Melodics timing drift and L/P hand accuracy', () => {
    const summary = summarizeTimingAndHands([
      { deltaMs: -20, hand: 'L', hit: true },
      { deltaMs: 40, hand: 'P', hit: true },
      { deltaMs: 380, hand: 'L', hit: false },
      { deltaMs: 10, hand: 'P', hit: true },
    ]);
    expect(summary.avgDeltaMs).toBe(10); // (-20 + 40 + 10) / 3
    expect(summary.leftAccuracy).toBe(50);
    expect(summary.rightAccuracy).toBe(100);
  });

  it('protects streak with Streak Freeze when 1 day is missed and returns weekly challenge', () => {
    const base = createInitialGamificationState();
    const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
    const normalized = normalizeDailyState({
      ...base,
      streakDays: 5,
      streakFreezes: 1,
      lastActiveDate: twoDaysAgo,
      dailyDate: twoDaysAgo,
    });
    expect(normalized.streakDays).toBe(6);
    expect(normalized.streakFreezes).toBe(0);

    const weekly = getCurrentWeeklyChallenge(new Date('2026-06-15T12:00:00Z'));
    expect(weekly.weekKey).toMatch(/^2026-W\d{2}$/);
    expect(weekly.xpReward).toBe(250);
  });
});
