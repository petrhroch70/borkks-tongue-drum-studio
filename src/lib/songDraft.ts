/**
 * Čisté (neměnné) operace nad rozpracovanou skladbou + sestavení a import skladby.
 * Bez DOM – jádro editoru sdílené s MIDI projektem.
 */
import { ALLOWED_DURATIONS } from './quantize';
import { YOUTUBE_RE, VALID_CATEGORIES, validateSongData } from './songSchema.mjs';
import type { Song, SongCategory, SongNote } from './songs';

export type DraftNote = SongNote;

export interface SongMeta {
  title: string;
  artist: string;
  category: SongCategory;
  difficulty: 1 | 2 | 3;
  key: string;
  bpm: number;
  tip: string;
  youtubeId: string;
}

export const DEFAULT_ARTIST = 'Vlastní tvorba';
export const DEFAULT_TIP = 'Vlastní zápis – hraj pomalu a nech každý tón doznít.';
export const KEY_OPTIONS = ['C dur', 'A moll'] as const;
export const DEFAULT_BPM = 80;
export const MIN_BPM = 40;
export const MAX_BPM = 200;

export function emptyMeta(): SongMeta {
  return {
    title: '',
    artist: '',
    category: 'hry',
    difficulty: 1,
    key: 'C dur',
    bpm: DEFAULT_BPM,
    tip: '',
    youtubeId: ''
  };
}

// ---- úpravy tónů ----

export function appendNote(notes: readonly DraftNote[], token: DraftNote['note'], duration: number): DraftNote[] {
  return [...notes, { note: token, duration }];
}

export function insertNote(
  notes: readonly DraftNote[],
  index: number,
  token: DraftNote['note'],
  duration: number
): DraftNote[] {
  const i = Math.max(0, Math.min(notes.length, index));
  return [...notes.slice(0, i), { note: token, duration }, ...notes.slice(i)];
}

export function replaceNote(notes: readonly DraftNote[], index: number, token: DraftNote['note']): DraftNote[] {
  if (index < 0 || index >= notes.length) return [...notes];
  return notes.map((n, i) => (i === index ? { ...n, note: token } : n));
}

export function setNoteDuration(notes: readonly DraftNote[], index: number, duration: number): DraftNote[] {
  if (index < 0 || index >= notes.length || !ALLOWED_DURATIONS.includes(duration)) return [...notes];
  return notes.map((n, i) => (i === index ? { ...n, duration } : n));
}

export function deleteNote(notes: readonly DraftNote[], index: number): DraftNote[] {
  if (index < 0 || index >= notes.length) return [...notes];
  return notes.filter((_, i) => i !== index);
}

// ---- validace formuláře ----

export type MetaErrors = Partial<Record<'title' | 'bpm' | 'youtubeId' | 'category' | 'difficulty' | 'key', string>>;

export function validateMeta(meta: SongMeta): MetaErrors {
  const e: MetaErrors = {};
  if (!meta.title.trim()) e.title = 'Název je povinný.';
  if (!Number.isInteger(meta.bpm) || meta.bpm < MIN_BPM || meta.bpm > MAX_BPM) {
    e.bpm = `Tempo musí být celé číslo ${MIN_BPM}–${MAX_BPM}.`;
  }
  const yt = meta.youtubeId.trim();
  if (yt !== '' && !YOUTUBE_RE.test(yt)) {
    e.youtubeId = 'ID videa má mít přesně 11 znaků (písmena, číslice, _ a -).';
  }
  if (!VALID_CATEGORIES.has(meta.category)) e.category = 'Neplatná kategorie.';
  if (![1, 2, 3].includes(meta.difficulty)) e.difficulty = 'Obtížnost musí být 1–3.';
  if (!(KEY_OPTIONS as readonly string[]).includes(meta.key)) e.key = 'Tónina musí být C dur nebo A moll.';
  return e;
}

/** Sestaví skladbu přesně ve schématu, které čeká scripts/validate-songs.mjs. */
export function buildSong(meta: SongMeta, notes: readonly DraftNote[], slug: string): Song {
  const title = meta.title.trim();
  const artist = meta.artist.trim() || DEFAULT_ARTIST;
  return {
    slug,
    title,
    artist,
    category: meta.category,
    difficulty: meta.difficulty,
    key: meta.key,
    bpm: meta.bpm,
    youtubeId: meta.youtubeId.trim(),
    youtubeSearch: `${artist} ${title} tongue drum cover`,
    chapters: [],
    tip: meta.tip.trim() || DEFAULT_TIP,
    notes: notes.map((n) => ({ note: n.note, duration: n.duration }))
  };
}

export function songToMeta(song: Song): SongMeta {
  return {
    title: song.title,
    artist: song.artist,
    category: song.category,
    difficulty: song.difficulty,
    key: song.key,
    bpm: song.bpm,
    tip: song.tip,
    youtubeId: song.youtubeId
  };
}

// ---- import / export ----

/** Serializace přesně jako v src/data/songs (2 mezery, koncový nový řádek). */
export function songToJson(song: Song): string {
  return `${JSON.stringify(song, null, 2)}\n`;
}

/** Název souboru ke stažení: slug.json (NN- si uživatel doplní podle README). */
export function exportFileName(song: Song): string {
  return `${song.slug}.json`;
}

export type ImportResult = { ok: true; song: Song; warnings: string[] } | { ok: false; errors: string[] };

/** Zvaliduje text JSON stejnými pravidly jako scripts/validate-songs.mjs. */
export function parseSongJson(text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return { ok: false, errors: [`Neplatný JSON (${err instanceof Error ? err.message : String(err)})`] };
  }
  const res = validateSongData(data);
  if (res.errors.length > 0) return { ok: false, errors: res.errors };
  return { ok: true, song: data as Song, warnings: res.warnings };
}
