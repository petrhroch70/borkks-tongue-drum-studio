import { create } from 'zustand';
import type { NoteToken } from '../lib/drumConfig';
import { getAllSongs, type Song } from '../lib/songs';
import { WARMUPS } from '../lib/warmups';
import type { AppSettings, AudioInputDeviceOption } from '../core/config/appSettings';
import {
  ACADEMY_MISSIONS,
  createInitialGamificationState,
  normalizeDailyState,
  type GamificationState,
} from '../core/gamification/gamificationEngine';
import type { LearnMode, LearnSessionResult, SongBestRecord } from '../core/learn/LearnEngine';
import {
  getDrumRuntime,
  type HitSource,
  type RuntimeSnapshot,
} from '../core/runtime/DrumStudioRuntime';
import { readLegacyMigrationData, storageAdapter } from '../core/storage/StorageAdapter';

export type AppSectionId = 'play' | 'learn' | 'guide' | 'create' | 'profile';

const BUILTIN_SONGS: Song[] = getAllSongs();
const WARMUP_LIST: Song[] = Object.values(WARMUPS);

const GAMIF_NS = 'gamification';
const RECORDS_NS = 'records';
const USER_SONGS_NS = 'user-songs';

function loadUserSongs(): Song[] {
  const saved = storageAdapter.get<Song[]>(USER_SONGS_NS, 'list');
  if (saved && Array.isArray(saved)) return saved;
  const legacy = readLegacyMigrationData();
  if (legacy.userSongs.length > 0) {
    storageAdapter.set(USER_SONGS_NS, 'list', legacy.userSongs);
    return legacy.userSongs;
  }
  return [];
}

function loadSongRecords(): Record<string, SongBestRecord> {
  const saved = storageAdapter.get<Record<string, SongBestRecord>>(RECORDS_NS, 'map');
  if (saved && typeof saved === 'object') return saved;
  const legacy = readLegacyMigrationData();
  const initial: Record<string, SongBestRecord> = {};
  for (const slug of legacy.masteredSlugs) {
    initial[slug] = {
      songSlug: slug,
      bestAccuracy: 100,
      bestScore: 0,
      bestCombo: 0,
      stars: 3,
      plays: 1,
      mastered: true,
      updatedAt: Date.now(),
    };
  }
  if (legacy.masteredSlugs.length > 0) {
    storageAdapter.set(RECORDS_NS, 'map', initial);
  }
  return initial;
}

function loadGamification(): GamificationState {
  const saved = storageAdapter.get<GamificationState>(GAMIF_NS, 'state');
  if (saved && typeof saved === 'object' && typeof saved.xp === 'number') {
    const normalized = normalizeDailyState(saved);
    if (normalized !== saved) storageAdapter.set(GAMIF_NS, 'state', normalized);
    return normalized;
  }
  const fresh = createInitialGamificationState();
  storageAdapter.set(GAMIF_NS, 'state', fresh);
  return fresh;
}

function getInitialRouteState(): { section: AppSectionId; slug: string } {
  const defaultSlug = BUILTIN_SONGS[0]?.slug ?? 'minecraft-sweden';
  if (typeof window === 'undefined') {
    return { section: 'play', slug: defaultSlug };
  }
  const m = /^\/skladba\/([a-z0-9-]+)\/?$/i.exec(window.location.pathname);
  if (m && m[1]) {
    const exists = BUILTIN_SONGS.some((s) => s.slug === m[1]);
    if (exists) return { section: 'learn', slug: m[1] };
  }
  const hash = window.location.hash;
  if (hash === '#vyuka' || hash === '#katalog') return { section: 'learn', slug: defaultSlug };
  if (hash === '#ucebnice') return { section: 'guide', slug: defaultSlug };
  if (hash === '#moje') return { section: 'create', slug: defaultSlug };
  if (hash === '#profil') return { section: 'profile', slug: defaultSlug };
  return { section: 'play', slug: defaultSlug };
}

interface StudioStoreState {
  activeSection: AppSectionId;
  snapshot: RuntimeSnapshot;
  builtinSongs: Song[];
  warmups: Song[];
  userSongs: Song[];
  selectedSongSlug: string;
  preferredLearnMode: LearnMode;
  records: Record<string, SongBestRecord>;
  gamification: GamificationState;
  lastHitToken: NoteToken | null;
  lastHitSeq: number;

  setActiveSection: (section: AppSectionId) => void;
  selectSongForLearn: (slug: string, mode?: LearnMode) => void;
  unlockAudio: () => Promise<boolean>;
  strikeToken: (token: NoteToken, velocity?: number, source?: HitSource, silent?: boolean) => void;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;
  toggleMic: () => Promise<void>;
  stopMic: () => void;
  enumerateMicrophones: () => Promise<AudioInputDeviceOption[]>;
  playTestArpeggio: () => void;
  panic: () => void;
  importCustomSample: (token: NoteToken, bytes: ArrayBuffer) => Promise<boolean>;
  clearCustomSamples: () => Promise<void>;

  recordLearnSession: (result: LearnSessionResult) => { isNewRecord: boolean };
  toggleMastered: (slug: string) => void;
  completeMission: (missionId: string) => void;
  saveUserSong: (song: Song) => void;
  deleteUserSong: (slug: string) => void;
  exportFullBackupJson: () => string;
  importFullBackupJson: (raw: string) => boolean;
}

const runtime = getDrumRuntime();
const initialRoute = getInitialRouteState();

export const useStudioStore = create<StudioStoreState>((set, get) => {
  runtime.subscribe((snap) => {
    set({ snapshot: snap });
  });

  runtime.onHit((evt) => {
    set((s) => {
      const nextHits = s.gamification.totalHits + 1;
      let nextGamif = { ...s.gamification, totalHits: nextHits };
      // Splnění denní jiskry "Volná hra" po 25 úderech
      if (nextHits % 25 === 0) {
        const playTask = nextGamif.dailyTasks.find((t) => t.category === 'play' && !t.completed);
        if (playTask) {
          nextGamif = {
            ...nextGamif,
            xp: nextGamif.xp + playTask.xpReward,
            dailyTasks: nextGamif.dailyTasks.map((t) =>
              t.id === playTask.id ? { ...t, completed: true } : t
            ),
          };
        }
        storageAdapter.set(GAMIF_NS, 'state', nextGamif);
      }
      // Pokud přišel zásah z mikrofonu, splň misi mic-check
      if (evt.source === 'mic' && !nextGamif.completedMissionIds.includes('mission-mic-check')) {
        const m = ACADEMY_MISSIONS.find((x) => x.id === 'mission-mic-check');
        if (m) {
          nextGamif = {
            ...nextGamif,
            xp: nextGamif.xp + m.xpReward,
            completedMissionIds: [...nextGamif.completedMissionIds, m.id],
          };
          storageAdapter.set(GAMIF_NS, 'state', nextGamif);
        }
      }
      return {
        lastHitToken: evt.token,
        lastHitSeq: s.lastHitSeq + 1,
        gamification: nextGamif,
      };
    });
  });

  return {
    activeSection: initialRoute.section,
    snapshot: runtime.getSnapshot(),
    builtinSongs: BUILTIN_SONGS,
    warmups: WARMUP_LIST,
    userSongs: loadUserSongs(),
    selectedSongSlug: initialRoute.slug,
    preferredLearnMode: 'arcade',
    records: loadSongRecords(),
    gamification: loadGamification(),
    lastHitToken: null,
    lastHitSeq: 0,

    setActiveSection: (section) => set({ activeSection: section }),

    selectSongForLearn: (slug, mode) => {
      set((s) => ({
        selectedSongSlug: slug,
        preferredLearnMode: mode ?? s.preferredLearnMode,
        activeSection: 'learn',
      }));
      if (typeof window !== 'undefined') {
        const isBuiltin = BUILTIN_SONGS.some((s) => s.slug === slug);
        const targetPath = isBuiltin ? `/skladba/${slug}` : '/';
        if (window.location.pathname !== targetPath) {
          window.history.replaceState(null, '', targetPath);
        }
      }
    },

    unlockAudio: () => runtime.unlockAudio(),

    strikeToken: (token, velocity = 0.88, source = 'pointer', silent = false) => {
      runtime.strikeToken(token, velocity, source, silent);
    },

    updateSettings: (patch) => {
      runtime.updateSettings(patch);
    },

    resetSettings: () => {
      runtime.resetSettings();
    },

    toggleMic: async () => {
      await runtime.toggleMic();
    },

    stopMic: () => {
      runtime.stopMic();
    },

    enumerateMicrophones: () => runtime.enumerateMicrophones(),

    playTestArpeggio: () => runtime.playTestArpeggio(),

    panic: () => runtime.panic(),

    importCustomSample: (token, bytes) => runtime.importCustomSample(token, bytes),

    clearCustomSamples: () => runtime.clearCustomSamples(),

    recordLearnSession: (result) => {
      const state = get();
      const prev = state.records[result.songSlug];
      const isNewRecord =
        !prev ||
        result.score > prev.bestScore ||
        result.accuracyPercent > prev.bestAccuracy ||
        result.stars > prev.stars;

      const nextRecord: SongBestRecord = {
        songSlug: result.songSlug,
        bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, result.accuracyPercent),
        bestScore: Math.max(prev?.bestScore ?? 0, result.score),
        bestCombo: Math.max(prev?.bestCombo ?? 0, result.maxCombo),
        stars: Math.max(prev?.stars ?? 0, result.stars) as 0 | 1 | 2 | 3,
        plays: (prev?.plays ?? 0) + 1,
        mastered: Boolean(prev?.mastered) || result.stars >= 3,
        updatedAt: result.completedAt,
      };

      const nextRecords = { ...state.records, [result.songSlug]: nextRecord };
      storageAdapter.set(RECORDS_NS, 'map', nextRecords);

      let nextGamif = normalizeDailyState(state.gamification);
      let bonusXp = 0;

      // Denní úkoly (Daily Spark)
      const taskCategory = result.mode === 'arcade' ? 'arcade' : 'practice';
      nextGamif = {
        ...nextGamif,
        songsCompleted: nextGamif.songsCompleted + 1,
        dailyTasks: nextGamif.dailyTasks.map((t) => {
          if (t.category === taskCategory && !t.completed) {
            bonusXp += t.xpReward;
            return { ...t, completed: true };
          }
          return t;
        }),
      };

      // Mise za rozcvičku nebo první 3 hvězdy
      const completed = new Set(nextGamif.completedMissionIds);
      const warmupMission = ACADEMY_MISSIONS.find((m) => m.warmupSlug === result.songSlug);
      if (warmupMission && !completed.has(warmupMission.id)) {
        completed.add(warmupMission.id);
        bonusXp += warmupMission.xpReward;
      }
      if (result.stars === 3 && !completed.has('mission-first-3star')) {
        const m3 = ACADEMY_MISSIONS.find((m) => m.id === 'mission-first-3star');
        if (m3) {
          completed.add(m3.id);
          bonusXp += m3.xpReward;
        }
      }

      nextGamif = {
        ...nextGamif,
        xp: nextGamif.xp + result.xpEarned + bonusXp,
        completedMissionIds: Array.from(completed),
      };
      storageAdapter.set(GAMIF_NS, 'state', nextGamif);

      set({ records: nextRecords, gamification: nextGamif });
      return { isNewRecord };
    },

    toggleMastered: (slug) => {
      const state = get();
      const prev = state.records[slug];
      const nextMastered = !(prev?.mastered ?? false);
      const nextRecord: SongBestRecord = prev
        ? { ...prev, mastered: nextMastered, updatedAt: Date.now() }
        : {
            songSlug: slug,
            bestAccuracy: nextMastered ? 100 : 0,
            bestScore: 0,
            bestCombo: 0,
            stars: nextMastered ? 3 : 0,
            plays: 0,
            mastered: nextMastered,
            updatedAt: Date.now(),
          };
      const nextRecords = { ...state.records, [slug]: nextRecord };
      storageAdapter.set(RECORDS_NS, 'map', nextRecords);
      set({ records: nextRecords });
    },

    completeMission: (missionId) => {
      const state = get();
      if (state.gamification.completedMissionIds.includes(missionId)) return;
      const m = ACADEMY_MISSIONS.find((x) => x.id === missionId);
      if (!m) return;
      const nextGamif: GamificationState = {
        ...state.gamification,
        xp: state.gamification.xp + m.xpReward,
        completedMissionIds: [...state.gamification.completedMissionIds, m.id],
      };
      storageAdapter.set(GAMIF_NS, 'state', nextGamif);
      set({ gamification: nextGamif });
    },

    saveUserSong: (song) => {
      const state = get();
      const exists = state.userSongs.some((s) => s.slug === song.slug);
      const nextList = exists
        ? state.userSongs.map((s) => (s.slug === song.slug ? song : s))
        : [song, ...state.userSongs];
      storageAdapter.set(USER_SONGS_NS, 'list', nextList);

      let nextGamif = state.gamification;
      if (!nextGamif.completedMissionIds.includes('mission-create-song')) {
        const m = ACADEMY_MISSIONS.find((x) => x.id === 'mission-create-song');
        if (m) {
          nextGamif = {
            ...nextGamif,
            xp: nextGamif.xp + m.xpReward,
            completedMissionIds: [...nextGamif.completedMissionIds, m.id],
          };
          storageAdapter.set(GAMIF_NS, 'state', nextGamif);
        }
      }
      set({ userSongs: nextList, gamification: nextGamif });
    },

    deleteUserSong: (slug) => {
      const nextList = get().userSongs.filter((s) => s.slug !== slug);
      storageAdapter.set(USER_SONGS_NS, 'list', nextList);
      set({ userSongs: nextList });
    },

    exportFullBackupJson: () => {
      return JSON.stringify(
        {
          app: 'borkks-tongue-drum-studio',
          version: 2,
          exportedAt: new Date().toISOString(),
          storage: storageAdapter.exportAll(),
        },
        null,
        2
      );
    },

    importFullBackupJson: (raw) => {
      try {
        const parsed = JSON.parse(raw) as {
          app?: string;
          storage?: Record<string, unknown>;
        };
        if (parsed.app !== 'borkks-tongue-drum-studio' || !parsed.storage) return false;
        const ok = storageAdapter.importAll(parsed.storage);
        if (!ok) return false;
        set({
          userSongs: loadUserSongs(),
          records: loadSongRecords(),
          gamification: loadGamification(),
        });
        return true;
      } catch {
        return false;
      }
    },
  };
});
