/** Uživatelské skladby v úložišti (klíč td_user_songs, pole JSON). */
import { KEYS, getJSON, setJSON } from './storage';
import { validateSongData } from './songSchema.mjs';
import type { Song } from './songs';

/** Načte uložené skladby; neplatné záznamy tiše přeskočí (poškozené úložiště nesmí shodit aplikaci). */
export function loadUserSongs(): Song[] {
  const raw = getJSON<unknown>(KEYS.userSongs, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Song[] = [];
  for (const item of raw) {
    if (validateSongData(item).errors.length > 0) continue;
    const s = item as Song;
    if (seen.has(s.slug)) continue;
    seen.add(s.slug);
    out.push(s);
  }
  return out;
}

export function saveUserSongs(songs: readonly Song[]): void {
  setJSON(KEYS.userSongs, songs);
}
