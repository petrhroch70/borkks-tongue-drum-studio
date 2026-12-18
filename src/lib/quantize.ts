/**
 * Převod časů úderů na délky tónů v dobách (bez DOM, bez závislostí).
 * Znovupoužitelné i pro nahrávání z MIDI kláves.
 */

/** Povolené délky tónů v dobách – shodné s validátorem skladeb. */
export const ALLOWED_DURATIONS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];

/** Délka posledního tónu nahrávky (nemá další úder, ze kterého by se spočítala). */
export const LAST_NOTE_DURATION = 2;

export interface TimedHit {
  token: string;
  /** Čas úderu v milisekundách (libovolný společný počátek, např. performance.now()). */
  time: number;
}

export interface QuantizedNote {
  note: string;
  duration: number;
}

/** Nejbližší povolená délka (při shodě vzdálenosti vyhrává kratší). */
export function quantizeBeats(beats: number): number {
  if (!Number.isFinite(beats) || beats <= 0) return ALLOWED_DURATIONS[0];
  let best = ALLOWED_DURATIONS[0];
  let bestDist = Infinity;
  for (const d of ALLOWED_DURATIONS) {
    const dist = Math.abs(d - beats);
    if (dist < bestDist - 1e-9) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

/** Milisekundy jedné doby při daném tempu. */
export function beatMs(bpm: number): number {
  return 60000 / bpm;
}

/**
 * Z nahraných úderů udělá tóny: rozestup dvou úderů = délka prvního tónu,
 * zakvantovaná na nejbližší povolenou hodnotu; poslední tón má délku `lastDuration`.
 * Vstup nemusí být seřazený.
 */
export function onsetsToNotes(
  hits: readonly TimedHit[],
  bpm: number,
  lastDuration: number = LAST_NOTE_DURATION
): QuantizedNote[] {
  const sorted = [...hits].sort((a, b) => a.time - b.time);
  const ms = beatMs(bpm);
  return sorted.map((h, i) => {
    const next = sorted[i + 1];
    const duration = next ? quantizeBeats((next.time - h.time) / ms) : lastDuration;
    return { note: h.token, duration };
  });
}

/** Délka tónu včetně následující pomlky: nejbližší násobek 1/4 doby, nejméně 1/4, nejvíce 16 dob. */
export function quantizeLong(beats: number): number {
  if (!Number.isFinite(beats) || beats <= 0) return ALLOWED_DURATIONS[0];
  return Math.min(16, Math.max(0.25, Math.round(beats * 4) / 4));
}
