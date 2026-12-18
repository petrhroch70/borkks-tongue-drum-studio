import type { NoteToken } from './drumConfig';
import { buildTimeline } from './timeline.mjs';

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

export type SongStatus =
  | 'verified_original'
  | 'verified_arrangement'
  | 'adapted_diatonic'
  | 'needs_review'
  | 'source_needed'
  | 'blocked_instrument'
  | 'blocked_rights';

export interface SongReference {
  recording?: string;
  /** Kandidát na tempo originálu – dokud není změřené z nahrávky, přehrává se `bpm`. */
  tempoCandidate?: { bpm: number; confidence: 'FACT' | 'PROBABLE' | 'HYPOTHESIS' | 'UNKNOWN'; note?: string };
  tempoNote?: string;
  keyOriginal?: string;
  transposeToC?: string;
  sourceNotes?: string;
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
  /** Mapa tempa [{beat,bpm}] – změny tempa uvnitř skladby; bez ní platí konstantní `bpm`. */
  tempoMap?: { beat: number; bpm: number }[];
  /** Stav kvality; bez pole = neověřeno. */
  status?: SongStatus;
  reference?: SongReference;
  /** Vědomé odchylky od originálu (schvaluje Petr). */
  deviations?: { beat: number; type: 'density' | 'pitch' | 'range'; reason: string; approved: boolean }[];
}

/** Průměrný počet úderů za sekundu – uvnitř stejné obtížnosti jdou napřed pomalejší skladby. */
function density(song: Song): number {
  const { steps } = buildTimeline(song.notes, song.tempoMap, song.bpm);
  const sec = steps.reduce((a, st) => a + st.seconds, 0);
  return sec > 0 ? song.notes.length / sec : 0;
}

export function getAllSongs(): Song[] {
  const modules = import.meta.glob<{ default: Song }>('../data/songs/*.json', { eager: true });
  return Object.entries(modules)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, mod]) => mod.default)
    .sort((a, b) => a.difficulty - b.difficulty || density(a) - density(b) || a.title.localeCompare(b.title, 'cs'));
}

export { STATUS_LABELS, bpmLabel, statusNote } from './songMeta';
