import { describe, expect, it } from 'vitest';
import {
  createInitialGamificationState,
  getRankForXp,
  normalizeDailyState,
  RANKS,
} from '../gamification/gamificationEngine';

describe('GamificationEngine ranks, streak, and Daily Spark', () => {
  it('resolves player ranks across all XP thresholds', () => {
    expect(getRankForXp(0).id).toBe(RANKS[0]!.id);
    expect(getRankForXp(250).id).toBe('steel-striker');
    expect(getRankForXp(1600).id).toBe('resonance-master');
    expect(getRankForXp(5000).id).toBe('drum-legend');
    expect(getRankForXp(5000).nextXp).toBeNull();
  });

  it('increments streak on consecutive day and resets when a day is missed', () => {
    const base = createInitialGamificationState();
    const today = new Date(`${base.dailyDate}T00:00:00Z`);
    const yesterday = new Date(today.getTime() - 86400000).toISOString().slice(0, 10);
    const threeDaysAgo = new Date(today.getTime() - 3 * 86400000).toISOString().slice(0, 10);

    const consecutive = normalizeDailyState({
      ...base,
      streakDays: 4,
      lastActiveDate: yesterday,
      dailyDate: yesterday,
    });
    expect(consecutive.streakDays).toBe(5);
    expect(consecutive.dailyTasks).toHaveLength(3);

    const broken = normalizeDailyState({
      ...base,
      streakDays: 7,
      lastActiveDate: threeDaysAgo,
      dailyDate: threeDaysAgo,
    });
    expect(broken.streakDays).toBe(1);
  });
});
