import type { Song } from '../../lib/songs';
import { validateSongData } from '../../lib/songSchema.mjs';

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]!);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Zakóduje vlastní skladbu do kompaktního URL parametru `?song=...` pro sdílení 1 klikem
 * bez serveru a bez účtu (inspirace BORKK'S BANGER STUDIO Patch Cards).
 */
export function encodeSongToShareParam(song: Song): string {
  const compact = {
    s: song.slug,
    t: song.title,
    a: song.artist,
    c: song.category,
    d: song.difficulty,
    k: song.key,
    b: song.bpm,
    p: song.tip,
    n: song.notes.map((x) => [x.note, x.duration]),
  };
  return toBase64Url(JSON.stringify(compact));
}

export function decodeSongFromShareParam(param: string): Song | null {
  try {
    if (!param || param.length > 16000) return null;
    const raw = JSON.parse(fromBase64Url(param)) as {
      s?: string;
      t?: string;
      a?: string;
      c?: string;
      d?: number;
      k?: string;
      b?: number;
      p?: string;
      n?: Array<[string, number]>;
    };
    if (!raw || !Array.isArray(raw.n)) return null;
    const candidate = {
      slug: raw.s || 'sdilena-skladba',
      title: raw.t || 'Sdílená skladba',
      artist: raw.a || 'Sdíleno odkazem',
      category: raw.c || 'hry',
      difficulty: raw.d || 1,
      key: raw.k || 'C dur',
      bpm: raw.b || 90,
      youtubeId: '',
      youtubeSearch: '',
      chapters: [{ time: 0, label: 'Hlavní motiv' }],
      tip: raw.p || 'Sdílená melodie pro Shamann 14″.',
      notes: raw.n.map(([note, duration]) => ({ note, duration })),
    };
    const checked = validateSongData(candidate);
    if (checked.errors.length > 0) return null;
    return candidate as Song;
  } catch {
    return null;
  }
}

export function buildSongShareUrl(song: Song): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://tonguedrum.berthroch.cz';
  return `${origin}/?song=${encodeSongToShareParam(song)}`;
}
