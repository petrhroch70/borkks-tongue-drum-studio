/**
 * Sdílená pravidla formátu skladby. Čistý JavaScript (ES modul) bez závislostí,
 * aby ho mohl importovat jak Node skript scripts/validate-songs.mjs (bez TS loaderu),
 * tak klientský kód přes songSchema.d.mts.
 *
 * Tohle je jediné místo pravdy pro validaci skladeb.
 */

export const VALID_NOTES = new Set([
  '3.', '4.', '5.', '6.', '7.',
  '1', '2', '3', '4', '5', '6', '7',
  '1°', '2°', '3°'
]);
export const VALID_CATEGORIES = new Set(['hry', 'filmy', 'rock', 'klasika']);
import { isOnGrid } from './timeline.mjs';

export const VALID_STATUSES = new Set([
  'verified_original',
  'verified_arrangement',
  'adapted_diatonic',
  'needs_review',
  'source_needed',
  'blocked_instrument',
  'blocked_rights'
]);
export const NICE_DURATIONS = new Set([0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]);
export const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const YOUTUBE_RE = /^[A-Za-z0-9_-]{11}$/;

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

/**
 * Zkontroluje jednu skladbu (už naparsovaný JSON).
 *
 * @param {unknown} data
 * @param {{ expectedSlug?: string }} [options] expectedSlug: slug musí být přesně tento
 *   (validátor souborů ho odvozuje z názvu souboru); bez něj se kontroluje jen tvar slugu.
 * @returns {{ errors: string[], warnings: string[], toneCount: number }}
 *   Zprávy jsou bez prefixu souboru – ten přidá volající.
 */
export function validateSongData(data, options = {}) {
  const errors = [];
  const warnings = [];
  const error = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    error('Kořen souboru musí být objekt');
    return { errors, warnings, toneCount: 0 };
  }

  // slug: povinný, kebab-case, případně shodný s očekávaným (název souboru bez "NN-" a ".json")
  if (!isNonEmptyString(data.slug)) {
    error('Chybí "slug"');
  } else {
    if (!SLUG_RE.test(data.slug)) {
      error(`"slug" "${data.slug}" není kebab-case`);
    }
    if (options.expectedSlug !== undefined && data.slug !== options.expectedSlug) {
      error(`"slug" "${data.slug}" musí odpovídat názvu souboru ("${options.expectedSlug}")`);
    }
  }

  for (const field of ['title', 'artist', 'key', 'tip']) {
    if (!isNonEmptyString(data[field])) {
      error(`Pole "${field}" musí být neprázdný řetězec`);
    }
  }

  if (typeof data.youtubeSearch !== 'string') {
    error('Pole "youtubeSearch" musí být řetězec');
  }

  if (!Number.isInteger(data.bpm) || data.bpm < 40 || data.bpm > 200) {
    error(`"bpm" musí být celé číslo 40–200 (je: ${JSON.stringify(data.bpm)})`);
  }

  if (typeof data.youtubeId !== 'string' || (data.youtubeId !== '' && !YOUTUBE_RE.test(data.youtubeId))) {
    error('"youtubeId" musí být prázdný řetězec, nebo přesně 11 znaků [A-Za-z0-9_-]');
  }

  if (!VALID_CATEGORIES.has(data.category)) {
    error(`Neplatná kategorie "${data.category}" (povoleno: hry, filmy, rock, klasika)`);
  }

  if (![1, 2, 3].includes(data.difficulty)) {
    error('Obtížnost musí být 1, 2 nebo 3');
  }

  // chapters: pole {time: číslo ≥ 0, label: neprázdný řetězec}, časy vzestupně
  if (!Array.isArray(data.chapters)) {
    error('"chapters" musí být pole');
  } else {
    let prevTime = -Infinity;
    data.chapters.forEach((ch, idx) => {
      if (ch === null || typeof ch !== 'object') {
        error(`[kapitola #${idx + 1}]: Musí být objekt {time, label}`);
        return;
      }
      if (typeof ch.time !== 'number' || !Number.isFinite(ch.time) || ch.time < 0) {
        error(`[kapitola #${idx + 1}]: "time" musí být číslo ≥ 0`);
      } else {
        if (ch.time <= prevTime) {
          error(`[kapitola #${idx + 1}]: Časy kapitol musí jít vzestupně`);
        }
        prevTime = ch.time;
      }
      if (!isNonEmptyString(ch.label)) {
        error(`[kapitola #${idx + 1}]: "label" musí být neprázdný řetězec`);
      }
    });
  }

  // volitelná pole formátu v2
  if (data.tempoMap !== undefined) {
    if (!Array.isArray(data.tempoMap) || data.tempoMap.length === 0) {
      error('"tempoMap" musí být neprázdné pole {beat, bpm}');
    } else {
      let prev = -1;
      data.tempoMap.forEach((seg, i) => {
        const okBeat = seg && typeof seg.beat === 'number' && Number.isFinite(seg.beat) && seg.beat >= 0;
        const okBpm = seg && typeof seg.bpm === 'number' && Number.isFinite(seg.bpm) && seg.bpm >= 30 && seg.bpm <= 260;
        if (!okBeat || !okBpm) error(`[tempoMap #${i + 1}]: "beat" musí být číslo ≥ 0 a "bpm" číslo 30–260`);
        else {
          if (i === 0 && seg.beat !== 0) error('[tempoMap #1]: první úsek musí začínat v době 0');
          if (seg.beat <= prev) error(`[tempoMap #${i + 1}]: doby musí růst`);
          prev = seg.beat;
        }
      });
    }
  }
  if (data.status !== undefined && !VALID_STATUSES.has(data.status)) {
    error(`Neplatný "status" "${data.status}"`);
  }
  if (data.deviations !== undefined) {
    if (!Array.isArray(data.deviations)) error('"deviations" musí být pole');
    else
      data.deviations.forEach((d, i) => {
        if (!d || typeof d.beat !== 'number' || !['density', 'pitch', 'range'].includes(d.type) || !isNonEmptyString(d.reason) || typeof d.approved !== 'boolean') {
          error(`[odchylka #${i + 1}]: očekává se {beat, type: density|pitch|range, reason, approved}`);
        }
      });
  }

  if (!Array.isArray(data.notes) || data.notes.length === 0) {
    error('Pole "notes" nesmí být prázdné');
    return { errors, warnings, toneCount: 0 };
  }

  data.notes.forEach((n, idx) => {
    if (n === null || typeof n !== 'object') {
      error(`[tón #${idx + 1}]: Musí být objekt {note, duration}`);
      return;
    }
    if (!VALID_NOTES.has(n.note)) {
      error(`[tón #${idx + 1}]: Nepovolený tón "${n.note}". Buben Shamann 14" má pouze: ${[...VALID_NOTES].join(', ')}`);
    }
    if (typeof n.duration !== 'number' || !Number.isFinite(n.duration) || n.duration <= 0) {
      error(`[tón #${idx + 1}]: Neplatná délka "${n.duration}"`);
    } else if (!isOnGrid(n.duration)) {
      error(`[tón #${idx + 1}]: Délka ${n.duration} neleží na mřížce 1/480 doby (povolené jsou i trioly a 1/16)`);
    } else if (Math.abs(n.duration * 4 - Math.round(n.duration * 4)) > 1e-9) {
      warn(`[tón #${idx + 1}]: Jemná délka ${n.duration} (triola nebo kratší než 1/4 doby) – ověř poslechem`);
    }
  });

  return { errors, warnings, toneCount: data.notes.length };
}
