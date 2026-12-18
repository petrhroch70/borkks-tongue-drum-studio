/**
 * Časování skladby v dobách a mapa tempa (P2 + P3). Čistý JS bez závislostí –
 * používá ho přehrávač, validátor i testy; znovupoužitelné pro projekt s MIDI klávesami.
 *
 * Délka tónu v tomto projektu = čas od úderu do dalšího úderu v dobách (čtvrťových).
 * Pomlka je proto jen delší doba čekání za předchozím tónem.
 */

/** Ticků na čtvrťovou dobu (jako v MIDI). Trioly i 1/16 jsou celá čísla ticků. */
export const PPQ = 480;

/** Leží délka v dobách na tick mřížce (toleruje zaokrouhlení typu 0,333333)? */
export function isOnGrid(beats) {
  if (typeof beats !== 'number' || !Number.isFinite(beats) || beats <= 0) return false;
  const ticks = beats * PPQ;
  return Math.abs(ticks - Math.round(ticks)) < 0.01;
}

/** Délka v dobách → celé ticky. */
export function toTicks(beats) {
  return Math.round(beats * PPQ);
}

/**
 * Normalizuje mapu tempa: seřazená, začíná v době 0, platná čísla.
 * Bez mapy nebo při chybě vrací jedno konstantní tempo.
 * @param {Array<{beat:number,bpm:number}>|undefined} tempoMap
 * @param {number} fallbackBpm
 */
export function normalizeTempoMap(tempoMap, fallbackBpm) {
  const ok =
    Array.isArray(tempoMap) &&
    tempoMap.length > 0 &&
    tempoMap.every((s) => s && Number.isFinite(s.beat) && s.beat >= 0 && Number.isFinite(s.bpm) && s.bpm > 0);
  if (!ok) return [{ beat: 0, bpm: fallbackBpm }];
  const segs = tempoMap.map((s) => ({ beat: s.beat, bpm: s.bpm })).sort((a, b) => a.beat - b.beat);
  if (segs[0].beat > 0) segs.unshift({ beat: 0, bpm: segs[0].bpm });
  return segs;
}

/** Tempo (BPM) platné v dané době. */
export function bpmAt(segs, beat) {
  let bpm = segs[0].bpm;
  for (const s of segs) {
    if (s.beat <= beat + 1e-9) bpm = s.bpm;
    else break;
  }
  return bpm;
}

/** Sekundy mezi dobami [from, to) – integrál přes úseky s různým tempem. */
export function beatsToSeconds(segs, from, to) {
  if (to <= from) return 0;
  let sec = 0;
  for (let i = 0; i < segs.length; i++) {
    const segStart = segs[i].beat;
    const segEnd = i + 1 < segs.length ? segs[i + 1].beat : Infinity;
    const a = Math.max(from, segStart);
    const b = Math.min(to, segEnd);
    if (b > a) sec += ((b - a) * 60) / segs[i].bpm;
  }
  return sec;
}

/**
 * Pro každý tón: počáteční doba, délka v sekundách (při rychlosti 1×) a tempo v okamžiku úderu.
 * @param {Array<{duration:number}>} notes
 */
export function buildTimeline(notes, tempoMap, fallbackBpm) {
  const segs = normalizeTempoMap(tempoMap, fallbackBpm);
  let beat = 0;
  const steps = notes.map((n) => {
    const start = beat;
    const sec = beatsToSeconds(segs, start, start + n.duration);
    beat += n.duration;
    return { startBeat: start, seconds: sec, bpm: bpmAt(segs, start) };
  });
  return { steps, totalBeats: beat, segs };
}
