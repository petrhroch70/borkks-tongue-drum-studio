import { create } from 'zustand';
import { storageAdapter } from '../core/storage/StorageAdapter';

export type AccentThemeId = 'neon-cyan' | 'crimson-metal' | 'pixel-violet' | 'toxic-acid';

export interface AccentThemeConfig {
  id: AccentThemeId;
  label: string;
  hex: string;
  ringClass: string;
  badgeClass: string;
  buttonClass: string;
  textClass: string;
}

export const ACCENT_THEMES: Readonly<Record<AccentThemeId, AccentThemeConfig>> = {
  'neon-cyan': {
    id: 'neon-cyan',
    label: 'Neon Cyan',
    hex: '#22d3ee',
    ringClass: 'ring-cyan-400/60 border-cyan-400/50',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    buttonClass: 'bg-cyan-500 hover:bg-cyan-400 text-zinc-950',
    textClass: 'text-cyan-400',
  },
  'crimson-metal': {
    id: 'crimson-metal',
    label: 'Crimson Metal',
    hex: '#f43f5e',
    ringClass: 'ring-rose-500/60 border-rose-500/50',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    buttonClass: 'bg-rose-500 hover:bg-rose-400 text-zinc-950',
    textClass: 'text-rose-400',
  },
  'pixel-violet': {
    id: 'pixel-violet',
    label: 'Pixel Violet',
    hex: '#a855f7',
    ringClass: 'ring-purple-500/60 border-purple-500/50',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    buttonClass: 'bg-purple-500 hover:bg-purple-400 text-zinc-950',
    textClass: 'text-purple-400',
  },
  'toxic-acid': {
    id: 'toxic-acid',
    label: 'Toxic Acid',
    hex: '#84cc16',
    ringClass: 'ring-lime-400/60 border-lime-400/50',
    badgeClass: 'bg-lime-500/15 text-lime-300 border-lime-500/30',
    buttonClass: 'bg-lime-400 hover:bg-lime-300 text-zinc-950',
    textClass: 'text-lime-400',
  },
};

export interface UserProfile {
  id: string;
  name: string;
  studioTitle: string;
  accent: AccentThemeId;
}

export const DEFAULT_BORKK_PROFILE: UserProfile = {
  id: 'borkk',
  name: 'Borkk',
  studioTitle: "BORKK'S TONGUE DRUM STUDIO",
  accent: 'neon-cyan',
};

const STORAGE_NS = 'profiles';
const STORAGE_KEY = 'state-v2';

interface PersistedProfiles {
  profiles: UserProfile[];
  activeProfileId: string;
}

function makeStudioTitle(name: string): string {
  const clean = name.trim();
  if (!clean) return DEFAULT_BORKK_PROFILE.studioTitle;
  const upper = clean.toUpperCase();
  return upper.endsWith('S') ? `${upper}' TONGUE DRUM STUDIO` : `${upper}'S TONGUE DRUM STUDIO`;
}

function loadInitial(): PersistedProfiles {
  const saved = storageAdapter.get<PersistedProfiles>(STORAGE_NS, STORAGE_KEY);
  if (saved && Array.isArray(saved.profiles) && saved.profiles.length > 0) {
    return {
      profiles: saved.profiles,
      activeProfileId: saved.activeProfileId || saved.profiles[0]!.id,
    };
  }
  return {
    profiles: [DEFAULT_BORKK_PROFILE],
    activeProfileId: DEFAULT_BORKK_PROFILE.id,
  };
}

interface ProfileStoreState {
  profiles: UserProfile[];
  activeProfileId: string;
  getActiveProfile: () => UserProfile;
  setActiveProfile: (id: string) => void;
  createProfile: (name: string, accent?: AccentThemeId) => void;
  deleteProfile: (id: string) => void;
  updateActiveAccent: (accent: AccentThemeId) => void;
  rehydrate: () => void;
}

const initial = loadInitial();

export const useProfileStore = create<ProfileStoreState>((set, get) => ({
  profiles: initial.profiles,
  activeProfileId: initial.activeProfileId,

  getActiveProfile: () => {
    const { profiles, activeProfileId } = get();
    return profiles.find((p) => p.id === activeProfileId) ?? DEFAULT_BORKK_PROFILE;
  },

  setActiveProfile: (id) => {
    const { profiles } = get();
    const found = profiles.find((p) => p.id === id);
    if (!found) return;
    set({ activeProfileId: found.id });
    storageAdapter.set<PersistedProfiles>(STORAGE_NS, STORAGE_KEY, {
      profiles,
      activeProfileId: found.id,
    });
  },

  createProfile: (name, accent = 'pixel-violet') => {
    const clean = name.trim().slice(0, 24);
    if (!clean) return;
    const id = `${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    const next: UserProfile = {
      id,
      name: clean,
      studioTitle: makeStudioTitle(clean),
      accent,
    };
    const nextProfiles = [...get().profiles, next];
    set({ profiles: nextProfiles, activeProfileId: next.id });
    storageAdapter.set<PersistedProfiles>(STORAGE_NS, STORAGE_KEY, {
      profiles: nextProfiles,
      activeProfileId: next.id,
    });
  },

  deleteProfile: (id) => {
    if (id === DEFAULT_BORKK_PROFILE.id) return;
    const nextProfiles = get().profiles.filter((p) => p.id !== id);
    if (nextProfiles.length === 0) return;
    const nextActive =
      get().activeProfileId === id ? nextProfiles[0]!.id : get().activeProfileId;
    set({ profiles: nextProfiles, activeProfileId: nextActive });
    storageAdapter.set<PersistedProfiles>(STORAGE_NS, STORAGE_KEY, {
      profiles: nextProfiles,
      activeProfileId: nextActive,
    });
  },

  updateActiveAccent: (accent) => {
    const { profiles, activeProfileId } = get();
    const nextProfiles = profiles.map((p) => (p.id === activeProfileId ? { ...p, accent } : p));
    set({ profiles: nextProfiles });
    storageAdapter.set<PersistedProfiles>(STORAGE_NS, STORAGE_KEY, {
      profiles: nextProfiles,
      activeProfileId,
    });
  },

  rehydrate: () => {
    const reloaded = loadInitial();
    set({ profiles: reloaded.profiles, activeProfileId: reloaded.activeProfileId });
  },
}));
