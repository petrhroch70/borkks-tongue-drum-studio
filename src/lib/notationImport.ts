/**
 * Import zápisu not z textu (bez DOM, bez závislostí na frameworku).
 * Znovupoužitelné i pro sesterský projekt s MIDI klávesami.
 *
 * Podporované zápisy (rozpozná se po jednotlivých „slovech“ oddělených mezerou):
 *
 *  1) Číslovaný (jianpu / zápis pro tongue drum): číslice 1–7, 1 = C4.
 *     - Níž o oktávu: tečka, podtržítko nebo čárka za číslicí (nebo tečka před ní): 5.  5_  .5
 *       Čárka je značka oktávy jen tehdy, když za žádnou čárkou na řádku není mezera
 *       („5,6,7,“); jinak je to oddělovač („5, 6, 7“).
 *     - Výš o oktávu: ° ' ’ ˙ * ^ ¹ za číslicí nebo před ní: 1°  1'  ˙1
 *       Značky se sčítají (5.. = o dvě oktávy níž).
 *     - Délka: výchozí 1 doba; každá samostatná pomlčka „-“ (nebo pomlčka přilepená
 *       za číslicí) přidá dobu: „5 - -“ = 3 doby. Výslovně: „5:2“, „3.:0,5“.
 *     - Křížek před číslicí: #4 (o půltón výš). „b4“ je vždy písmenný zápis.
 *     - „0“ je pomlka: prodlouží předchozí tón (čeká se, neuhodí se); na začátku se vynechá.
 *  2) Písmenný: C D E F G A B/H s # nebo b a číslem oktávy: C4 F#3 Bb4 H4, i malými.
 *     Bez čísla oktávy se bere oktáva 4. Odděluje se mezerou, čárkou, středníkem,
 *     lomítkem nebo pomlčkou (C4-D4-E4). Výslovná délka: „C4:2“. Samostatná pomlčka
 *     se u písmen bere jen jako oddělovač (nepodlužuje).
 *     České „H“ = B: pokud text obsahuje kdekoli H, je „B“ = Bb, jinak je B = H (anglicky).
 *  3) Svislé čáry taktů „|“ se ignorují. Cokoli jiného (text písně, akordy…) se přeskočí
 *     s upozorněním; funkce nikdy nevyhazuje výjimku. Řádek, kde se nerozpozná aspoň
 *     60 % slov, se bere jako text a přeskočí se celý.
 */
import { SHAMANN_15_TONGUES, type NoteToken } from './drumConfig';
import { quantizeBeats, quantizeLong } from './quantize';

export interface ParsedNote {
  /** MIDI číslo, C4 = 60. */
  midi: number;
  /** Délka v dobách (zakvantovaná na povolené hodnoty). */
  duration: number;
}

export type NotationFormat = 'jianpu' | 'letters' | 'mixed' | 'none';

export interface ParseResult {
  notes: ParsedNote[];
  warnings: string[];
  format: NotationFormat;
  /** Text obsahoval české H, takže B bylo bráno jako Bb. */
  czechH: boolean;
}

export const MAX_IMPORT_NOTES = 2000;
const LINE_ACCEPT_RATIO = 0.6;

const JIANPU_SEMI = [0, 2, 4, 5, 7, 9, 11]; // 1..7
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11, H: 11 };
const UP_MARKS = '°\'˙*^¹';
const DOWN_MARKS = '._';
const DASHES = '-–—';

const CZ_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'H'];

/** Český název tónu s oktávou (B se píše H): 59 → „H3“. */
export function noteName(midi: number): string {
  const m = Math.round(midi);
  return `${CZ_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`;
}

interface Entry {
  fmt: 'jianpu' | 'letters';
  /** Pro jianpu už hotové; pro písmena se dopočítá po zjištění, zda je v textu H. */
  midi: number;
  letter?: string;
  acc?: number;
  oct?: number;
  raw: number;
  explicit: boolean;
  /** Pomlka (0): drží čas, ale neuhodí tón. */
  rest?: boolean;
}

interface ChunkResult {
  entries: Entry[];
  hasRest: boolean;
}

const DUR_RE = /^:(\d+(?:[.,]\d+)?)/;

function parseDur(s: string): number {
  const v = Number(s.replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : 1;
}

function parseJianpuChunk(chunk: string, commaIsMark: boolean): ChunkResult | null {
  const entries: Entry[] = [];
  let hasRest = false;
  let i = 0;
  const n = chunk.length;
  while (i < n) {
    let oct = 0;
    let acc = 0;
    // značky před číslicí (oktávy, případně křížek #4)
    while (i < n && (UP_MARKS.includes(chunk[i]) || chunk[i] === '.' || chunk[i] === '_' || chunk[i] === '#')) {
      if (chunk[i] === '#') acc++;
      else oct += UP_MARKS.includes(chunk[i]) ? 1 : -1;
      i++;
    }
    if (i >= n || chunk[i] < '0' || chunk[i] > '7') {
      // oddělovače mezi položkami, případně konec
      if (i < n && ',;/'.includes(chunk[i]) && oct === 0 && acc === 0) {
        i++;
        continue;
      }
      return null;
    }
    const digit = chunk.charCodeAt(i) - 48;
    i++;
    while (i < n) {
      const c = chunk[i];
      if (UP_MARKS.includes(c)) oct++;
      else if (DOWN_MARKS.includes(c)) oct--;
      else if (c === ',' && commaIsMark) oct--;
      else break;
      i++;
    }
    let explicit: number | null = null;
    const dm = DUR_RE.exec(chunk.slice(i));
    if (dm) {
      explicit = parseDur(dm[1]);
      i += dm[0].length;
    }
    let dashes = 0;
    while (i < n && DASHES.includes(chunk[i])) {
      dashes++;
      i++;
    }
    if (digit === 0) {
      hasRest = true;
      entries.push({ fmt: 'jianpu', midi: 0, raw: explicit ?? 1 + dashes, explicit: explicit !== null, rest: true });
      continue;
    }
    entries.push({
      fmt: 'jianpu',
      midi: 60 + JIANPU_SEMI[digit - 1] + 12 * oct + acc,
      raw: explicit ?? 1 + dashes,
      explicit: explicit !== null
    });
  }
  return entries.length > 0 || hasRest ? { entries, hasRest } : null;
}

const LETTER_RE = /^([A-Ha-h])(#|b)?(\d)?(?::(\d+(?:[.,]\d+)?))?/;

function parseLetterChunk(chunk: string): ChunkResult | null {
  const entries: Entry[] = [];
  let rest = chunk;
  let expectNote = true;
  while (rest.length > 0) {
    if (!expectNote) {
      const m = /^[,;/\-–—]+/.exec(rest);
      if (!m) return null;
      rest = rest.slice(m[0].length);
      expectNote = true;
      continue;
    }
    const m = LETTER_RE.exec(rest);
    if (!m) return null;
    rest = rest.slice(m[0].length);
    entries.push({
      fmt: 'letters',
      midi: 0,
      letter: m[1].toUpperCase(),
      acc: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0,
      oct: m[3] === undefined ? 4 : Number(m[3]),
      raw: m[4] !== undefined ? parseDur(m[4]) : 1,
      explicit: m[4] !== undefined
    });
    expectNote = false;
  }
  return entries.length > 0 ? { entries, hasRest: false } : null;
}

function normalize(text: string): string {
  return text
    .replace(/[’‘´`]/g, "'")
    .replace(/[｜│¦|]/g, ' ')
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/[  -​　]/g, ' ');
}

/** Rozparsuje text s notami. Nikdy nevyhazuje výjimku. */
export function parse(text: string): ParseResult {
  const warnings: string[] = [];
  const entries: Entry[] = [];
  const skipped: string[] = [];
  let rests = 0;
  let skippedLines = 0;
  let hasH = false;
  try {
    const lines = normalize(String(text ?? '')).split(/\r\n|\r|\n/);
    for (const line of lines) {
      const chunks = line.split(/\s+/).filter((c) => c.length > 0);
      if (chunks.length === 0) continue;
      const commaIsMark = !/,[ \t]+\S/.test(line);
      const lineEntries: Entry[] = [];
      let lineRests = 0;
      let good = 0;
      let counted = 0;
      const lineSkipped: string[] = [];
      for (const c of chunks) {
        if (/^[-–—]+$/.test(c)) {
          // samostatné pomlčky: u jianpu podlouží předchozí tón
          const last = lineEntries[lineEntries.length - 1];
          if (last && last.fmt === 'jianpu' && !last.explicit) last.raw += c.length;
          continue;
        }
        counted++;
        const r = parseJianpuChunk(c, commaIsMark) ?? parseLetterChunk(c);
        if (!r) {
          lineSkipped.push(c);
          continue;
        }
        good++;
        lineRests += r.hasRest ? 1 : 0;
        lineEntries.push(...r.entries);
      }
      if (counted === 0) continue;
      if (good / counted < LINE_ACCEPT_RATIO) {
        skippedLines++;
        continue;
      }
      rests += lineRests;
      skipped.push(...lineSkipped);
      for (const e of lineEntries) {
        if (e.fmt === 'letters' && e.letter === 'H') hasH = true;
      }
      // H se zjišťuje v celém textu, až po průchodu – tady jen sbíráme
      entries.push(...lineEntries);
    }
  } catch {
    warnings.push('Text se nepodařilo celý zpracovat.');
  }

  // české H: celý text obsahuje H → B znamená Bb
  const czechH = hasH || entries.some((e) => e.fmt === 'letters' && e.letter === 'H');
  let jp = 0;
  let lt = 0;
  const notes: ParsedNote[] = [];
  let rounded = 0;
  // pomlky (P1): prodlouží čekání za předchozím tónem; pomlka na začátku se vynechá
  let leadRest = 0;
  const restAfter = new Map<number, number>(); // index tónu → dodatečné doby
  {
    let n = 0;
    for (const e of entries) {
      if (e.rest) {
        if (n === 0) leadRest += e.raw;
        else restAfter.set(n - 1, (restAfter.get(n - 1) ?? 0) + e.raw);
      } else n++;
    }
  }
  let noteNo = 0;
  for (const e of entries) {
    if (e.rest) continue;
    if (notes.length >= MAX_IMPORT_NOTES) {
      warnings.push(`Víc než ${MAX_IMPORT_NOTES} tónů – zbytek je ořezaný.`);
      break;
    }
    let midi = e.midi;
    if (e.fmt === 'letters') {
      const pc = LETTER_PC[e.letter ?? 'C'];
      const base = e.letter === 'B' && czechH ? 10 : pc;
      midi = 12 * ((e.oct ?? 4) + 1) + base + (e.acc ?? 0);
      lt++;
    } else {
      jp++;
    }
    const extra = restAfter.get(noteNo) ?? 0;
    const duration = extra > 0 ? quantizeLong(e.raw + extra) : quantizeBeats(e.raw);
    if (Math.abs(duration - (e.raw + extra)) > 1e-9) rounded++;
    notes.push({ midi, duration });
    noteNo++;
  }

  if (czechH && notes.length > 0) warnings.push('V textu je H, takže „B“ je brané jako Bb.');
  if (rests > 0) warnings.push('Pomlky (0) jsou započítané jako čekání za předchozím tónem (rytmus zůstává).');
  if (leadRest > 0) warnings.push('Pomlka na začátku je vynechaná – odpočet ji nahrazuje.');
  if (rounded > 0) warnings.push(`Délky u ${rounded} tónů jsou zaokrouhlené na povolené hodnoty (0,25 až 4 doby).`);
  if (skippedLines > 0) warnings.push(`Přeskočeno ${skippedLines} řádků, které vypadají jako text.`);
  if (skipped.length > 0) {
    const shown = skipped.slice(0, 5).map((s) => `„${s.length > 16 ? `${s.slice(0, 16)}…` : s}“`);
    warnings.push(
      `Nerozpoznáno a přeskočeno: ${shown.join(', ')}${skipped.length > 5 ? ` a dalších ${skipped.length - 5}` : ''}.`
    );
  }
  const format: NotationFormat = jp > 0 && lt > 0 ? 'mixed' : jp > 0 ? 'jianpu' : lt > 0 ? 'letters' : 'none';
  return { notes, warnings, format, czechH };
}

// ---- přizpůsobení bubnu ----

const SEMI_FROM_C: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

interface DrumPitch {
  midi: number;
  token: NoteToken;
}

const DRUM: DrumPitch[] = SHAMANN_15_TONGUES.map((t) => {
  const m = /^([A-G])(#?)(\d)$/.exec(t.pitch);
  if (!m) throw new Error(`Neplatná výška ${t.pitch}`);
  return { midi: 12 * (Number(m[3]) + 1) + SEMI_FROM_C[m[1]] + (m[2] ? 1 : 0), token: t.token };
}).sort((a, b) => a.midi - b.midi);

const DRUM_MIN = DRUM[0].midi;
const DRUM_MAX = DRUM[DRUM.length - 1].midi;
const DRUM_BY_MIDI = new Map(DRUM.map((d) => [d.midi, d.token]));

export const MIN_SHIFT = -24;
export const MAX_SHIFT = 24;

export interface FitOptions {
  /** Pevný posun v půltónech; bez něj se vybere nejlepší automaticky. */
  shift?: number;
}

export interface AdjustedNote {
  /** Pořadí tónu (od 0). */
  index: number;
  /** Původní tón po posunu, např. „F#4“ (české názvy, H). */
  original: string;
  token: NoteToken;
}

export interface FitResult {
  notes: { note: NoteToken; duration: number }[];
  shift: number;
  exactCount: number;
  adjusted: AdjustedNote[];
}

function nearestDrum(midi: number): DrumPitch {
  let best = DRUM[0];
  let bestDist = Infinity;
  for (const d of DRUM) {
    const dist = Math.abs(d.midi - midi);
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

function scoreShift(notes: readonly ParsedNote[], shift: number): { exact: number; inRange: number } {
  let exact = 0;
  let inRange = 0;
  for (const n of notes) {
    const m = n.midi + shift;
    if (DRUM_BY_MIDI.has(m)) exact++;
    if (m >= DRUM_MIN && m <= DRUM_MAX) inRange++;
  }
  return { exact, inRange };
}

/** Nejlepší posun: nejvíc přesných zásahů, pak menší |posun|, pak víc tónů v rozsahu bubnu. */
export function bestShift(notes: readonly ParsedNote[]): number {
  let best = 0;
  let bestScore = scoreShift(notes, 0);
  for (let s = MIN_SHIFT; s <= MAX_SHIFT; s++) {
    if (s === 0) continue;
    const sc = scoreShift(notes, s);
    let better = false;
    if (sc.exact !== bestScore.exact) better = sc.exact > bestScore.exact;
    else if (Math.abs(s) !== Math.abs(best)) better = Math.abs(s) < Math.abs(best);
    else if (sc.inRange !== bestScore.inRange) better = sc.inRange > bestScore.inRange;
    else better = s > best; // při úplné shodě raději nahoru
    if (better) {
      best = s;
      bestScore = sc;
    }
  }
  return best;
}

/** Převede tóny na tokeny bubnu; co na bubnu není, jde na nejbližší tón a vypíše se. */
export function fitToDrum(notes: readonly ParsedNote[], opts: FitOptions = {}): FitResult {
  const shift =
    typeof opts.shift === 'number' && Number.isFinite(opts.shift) ? Math.round(opts.shift) : bestShift(notes);
  const out: FitResult['notes'] = [];
  const adjusted: AdjustedNote[] = [];
  let exactCount = 0;
  notes.forEach((n, index) => {
    const m = n.midi + shift;
    const exact = DRUM_BY_MIDI.get(m);
    if (exact) {
      exactCount++;
      out.push({ note: exact, duration: quantizeLong(n.duration) });
    } else {
      const d = nearestDrum(m);
      adjusted.push({ index, original: noteName(m), token: d.token });
      out.push({ note: d.token, duration: quantizeLong(n.duration) });
    }
  });
  return { notes: out, shift, exactCount, adjusted };
}

/** „posun o −3 půltóny“, „bez posunu“ (správný český tvar množného čísla, znaménko mínus). */
export function shiftLabel(shift: number): string {
  if (shift === 0) return 'bez posunu';
  const a = Math.abs(shift);
  const unit = a === 1 ? 'půltón' : a >= 2 && a <= 4 ? 'půltóny' : 'půltónů';
  return `posun o ${shift < 0 ? '−' : '+'}${a} ${unit}`;
}
