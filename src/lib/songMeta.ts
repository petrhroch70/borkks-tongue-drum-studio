/** Lehké pomocné funkce k metadatům skladeb (bez import.meta.glob, použitelné i v klientském skriptu). */
import type { Song, SongStatus } from './songs';

export const STATUS_LABELS: Record<SongStatus, string> = {
  verified_original: 'Ověřeno vůči originálu',
  verified_arrangement: 'Ověřená aranž',
  adapted_diatonic: 'Upraveno pro buben',
  needs_review: 'Neověřeno vůči originálu',
  source_needed: 'Čeká na podklad',
  blocked_instrument: 'Nelze na bubnu',
  blocked_rights: 'Práva nevyjasněna'
};

/** „88 BPM“ nebo „75→194 BPM“ u skladeb s mapou tempa. */
export function bpmLabel(song: Pick<Song, 'bpm' | 'tempoMap'>): string {
  const t = song.tempoMap;
  if (t && t.length > 1) {
    const first = t[0].bpm;
    const last = t[t.length - 1].bpm;
    if (first !== last) return `${first}→${last} BPM`;
  }
  return `${song.bpm} BPM`;
}

/** Štítek stavu kvality; ověřené skladby štítek nemají. */
export function statusNote(song: Pick<Song, 'status'>): string | null {
  const s = song.status;
  if (!s || s === 'verified_original') return null;
  return STATUS_LABELS[s];
}
