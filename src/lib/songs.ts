import type { NoteToken } from './drumConfig';

import type { SongCategory } from './categories';

export type { SongCategory };
export { CATEGORY_LABELS } from './categories';

export interface SongNote {
  note: NoteToken;
  duration: number;
  lyric?: string;
}

export interface SongChapter {
  /** Začátek pasáže v sekundách. */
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
  /** ID videa na YouTube; prázdné = jen odkaz na vyhledávání. */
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
