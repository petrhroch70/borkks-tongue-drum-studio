import type { NoteToken } from './drumConfig';

export type SongCategory = 'hry' | 'filmy' | 'rock';

export interface SongNote {
  note: NoteToken;
  duration: number;
  lyric?: string;
}

export interface SongChapter {
  time: number;
  label: string;
}

export interface Song {
  slug: string;
  title: string;
  artist: string;
  category: SongCategory;
  difficulty: 1 | 2 | 3;
  key: string;
  bpm: number;
  youtubeId: string;
  youtubeSearch: string;
  chapters: SongChapter[];
  tip: string;
  notes: SongNote[];
}

export function getAllSongs(): Song[] {
  const modules = import.meta.glob<{ default: Song }>('../data/songs/*.json', { eager: true });
  return Object.entries(modules)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, mod]) => mod.default);
}

export const CATEGORY_LABELS: Record<SongCategory, { name: string; badge: string }> = {
  hry: { name: 'Hry', badge: '🎮 Hry' },
  filmy: { name: 'Filmy & Seriály', badge: '🎬 Filmy & Seriály' },
  rock: { name: 'Rock & Metal', badge: '🎸 Rock & Metal' }
};
