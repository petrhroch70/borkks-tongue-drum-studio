export interface RankInfo {
  id: string;
  nameKey: string;
  minXp: number;
  nextXp: number | null;
}

export interface DailySparkTask {
  id: string;
  category: 'arcade' | 'practice' | 'play';
  titleKey: string;
  completed: boolean;
  xpReward: number;
}

export interface AcademyMission {
  id: string;
  titleKey: string;
  descKey: string;
  warmupSlug?: string;
  xpReward: number;
}

export interface GamificationState {
  xp: number;
  streakDays: number;
  lastActiveDate: string; // YYYY-MM-DD
  totalHits: number;
  songsCompleted: number;
  completedMissionIds: string[];
  dailyDate: string;
  dailyTasks: DailySparkTask[];
}

export const RANKS: readonly RankInfo[] = [
  { id: 'rhythm-seeker', nameKey: 'ranks.rhythmSeeker', minXp: 0, nextXp: 200 },
  { id: 'steel-striker', nameKey: 'ranks.steelStriker', minXp: 200, nextXp: 500 },
  { id: 'echo-weaver', nameKey: 'ranks.echoWeaver', minXp: 500, nextXp: 950 },
  { id: 'groove-monk', nameKey: 'ranks.grooveMonk', minXp: 950, nextXp: 1550 },
  { id: 'resonance-master', nameKey: 'ranks.resonanceMaster', minXp: 1550, nextXp: 2400 },
  { id: 'drum-legend', nameKey: 'ranks.drumLegend', minXp: 2400, nextXp: null },
];

export const ACADEMY_MISSIONS: readonly AcademyMission[] = [
  {
    id: 'mission-warmup-scale',
    titleKey: 'guide.missions.scale.title',
    descKey: 'guide.missions.scale.desc',
    warmupSlug: 'warmup-scale',
    xpReward: 90,
  },
  {
    id: 'mission-warmup-bass',
    titleKey: 'guide.missions.bass.title',
    descKey: 'guide.missions.bass.desc',
    warmupSlug: 'warmup-bass',
    xpReward: 100,
  },
  {
    id: 'mission-warmup-chord',
    titleKey: 'guide.missions.chord.title',
    descKey: 'guide.missions.chord.desc',
    warmupSlug: 'warmup-chord',
    xpReward: 110,
  },
  {
    id: 'mission-first-3star',
    titleKey: 'guide.missions.first3star.title',
    descKey: 'guide.missions.first3star.desc',
    xpReward: 150,
  },
  {
    id: 'mission-mic-check',
    titleKey: 'guide.missions.micCheck.title',
    descKey: 'guide.missions.micCheck.desc',
    xpReward: 120,
  },
  {
    id: 'mission-create-song',
    titleKey: 'guide.missions.createSong.title',
    descKey: 'guide.missions.createSong.desc',
    xpReward: 140,
  },
];

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getRankForXp(xp: number): RankInfo {
  let current = RANKS[0]!;
  for (const r of RANKS) {
    if (xp >= r.minXp) current = r;
  }
  return current;
}

export function createDailySparkTasks(dateStr: string): DailySparkTask[] {
  return [
    {
      id: `spark-play-${dateStr}`,
      category: 'play',
      titleKey: 'gamification.dailyTasks.play',
      completed: false,
      xpReward: 60,
    },
    {
      id: `spark-practice-${dateStr}`,
      category: 'practice',
      titleKey: 'gamification.dailyTasks.practice',
      completed: false,
      xpReward: 75,
    },
    {
      id: `spark-arcade-${dateStr}`,
      category: 'arcade',
      titleKey: 'gamification.dailyTasks.arcade',
      completed: false,
      xpReward: 90,
    },
  ];
}

export function createInitialGamificationState(): GamificationState {
  const today = getTodayIsoDate();
  return {
    xp: 0,
    streakDays: 1,
    lastActiveDate: today,
    totalHits: 0,
    songsCompleted: 0,
    completedMissionIds: [],
    dailyDate: today,
    dailyTasks: createDailySparkTasks(today),
  };
}

export function normalizeDailyState(state: GamificationState): GamificationState {
  const today = getTodayIsoDate();
  if (state.dailyDate === today) return state;

  const prevDate = new Date(`${state.lastActiveDate}T00:00:00Z`).getTime();
  const todayDate = new Date(`${today}T00:00:00Z`).getTime();
  const diffDays = Math.round((todayDate - prevDate) / 86400000);
  const nextStreak = diffDays === 1 ? state.streakDays + 1 : diffDays <= 0 ? state.streakDays : 1;

  return {
    ...state,
    streakDays: nextStreak,
    lastActiveDate: today,
    dailyDate: today,
    dailyTasks: createDailySparkTasks(today),
  };
}
