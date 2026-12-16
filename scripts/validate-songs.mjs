import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SONGS_DIR = path.join(ROOT, 'src', 'data', 'songs');

const VALID_NOTES = new Set([
  '3.', '4.', '5.', '6.', '7.',
  '1', '2', '3', '4', '5', '6', '7',
  '1°', '2°', '3°'
]);
const VALID_CATEGORIES = new Set(['hry', 'filmy', 'rock']);
const NICE_DURATIONS = new Set([0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]);
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const YOUTUBE_RE = /^[A-Za-z0-9_-]{11}$/;

const isNonEmptyString = (v) => typeof v === 'string' && v.trim().length > 0;

const files = fs.readdirSync(SONGS_DIR).filter((f) => f.endsWith('.json')).sort();
let errorCount = 0;
let warningCount = 0;
let toneCount = 0;
const slugs = new Set();

const error = (msg) => {
  console.error(`❌ ${msg}`);
  errorCount++;
};
const warn = (msg) => {
  console.warn(`⚠️  ${msg}`);
  warningCount++;
};

for (const file of files) {
  const fullPath = path.join(SONGS_DIR, file);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    error(`${file}: Neplatný JSON (${err.message})`);
    continue;
  }

  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    error(`${file}: Kořen souboru musí být objekt`);
    continue;
  }

  // slug: povinný, kebab-case, shodný s názvem souboru bez "NN-" a ".json"
  const expectedSlug = file.replace(/^\d+-/, '').replace(/\.json$/, '');
  if (!isNonEmptyString(data.slug)) {
    error(`${file}: Chybí "slug"`);
  } else {
    if (!SLUG_RE.test(data.slug)) {
      error(`${file}: "slug" "${data.slug}" není kebab-case`);
    }
    if (data.slug !== expectedSlug) {
      error(`${file}: "slug" "${data.slug}" musí odpovídat názvu souboru ("${expectedSlug}")`);
    }
    if (slugs.has(data.slug)) {
      error(`${file}: Duplicitní slug "${data.slug}"`);
    }
    slugs.add(data.slug);
  }

  for (const field of ['title', 'artist', 'key', 'tip']) {
    if (!isNonEmptyString(data[field])) {
      error(`${file}: Pole "${field}" musí být neprázdný řetězec`);
    }
  }

  if (typeof data.youtubeSearch !== 'string') {
    error(`${file}: Pole "youtubeSearch" musí být řetězec`);
  }

  if (!Number.isInteger(data.bpm) || data.bpm < 40 || data.bpm > 200) {
    error(`${file}: "bpm" musí být celé číslo 40–200 (je: ${JSON.stringify(data.bpm)})`);
  }

  if (typeof data.youtubeId !== 'string' || (data.youtubeId !== '' && !YOUTUBE_RE.test(data.youtubeId))) {
    error(`${file}: "youtubeId" musí být prázdný řetězec, nebo přesně 11 znaků [A-Za-z0-9_-]`);
  }

  if (!VALID_CATEGORIES.has(data.category)) {
    error(`${file}: Neplatná kategorie "${data.category}" (povoleno: hry, filmy, rock)`);
  }

  if (![1, 2, 3].includes(data.difficulty)) {
    error(`${file}: Obtížnost musí být 1, 2 nebo 3`);
  }

  // chapters: pole {time: číslo ≥ 0, label: neprázdný řetězec}, časy vzestupně
  if (!Array.isArray(data.chapters)) {
    error(`${file}: "chapters" musí být pole`);
  } else {
    let prevTime = -Infinity;
    data.chapters.forEach((ch, idx) => {
      if (ch === null || typeof ch !== 'object') {
        error(`${file} [kapitola #${idx + 1}]: Musí být objekt {time, label}`);
        return;
      }
      if (typeof ch.time !== 'number' || !Number.isFinite(ch.time) || ch.time < 0) {
        error(`${file} [kapitola #${idx + 1}]: "time" musí být číslo ≥ 0`);
      } else {
        if (ch.time <= prevTime) {
          error(`${file} [kapitola #${idx + 1}]: Časy kapitol musí jít vzestupně`);
        }
        prevTime = ch.time;
      }
      if (!isNonEmptyString(ch.label)) {
        error(`${file} [kapitola #${idx + 1}]: "label" musí být neprázdný řetězec`);
      }
    });
  }

  if (!Array.isArray(data.notes) || data.notes.length === 0) {
    error(`${file}: Pole "notes" nesmí být prázdné`);
    continue;
  }

  toneCount += data.notes.length;

  data.notes.forEach((n, idx) => {
    if (n === null || typeof n !== 'object') {
      error(`${file} [tón #${idx + 1}]: Musí být objekt {note, duration}`);
      return;
    }
    if (!VALID_NOTES.has(n.note)) {
      error(
        `${file} [tón #${idx + 1}]: Nepovolený tón "${n.note}". Buben Shamann 14" má pouze: ${[...VALID_NOTES].join(', ')}`
      );
    }
    if (typeof n.duration !== 'number' || !Number.isFinite(n.duration) || n.duration <= 0) {
      error(`${file} [tón #${idx + 1}]: Neplatná délka "${n.duration}"`);
    } else if (!NICE_DURATIONS.has(n.duration)) {
      warn(`${file} [tón #${idx + 1}]: Netypická délka ${n.duration} (obvyklé: 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4)`);
    }
  });
}

const status = errorCount === 0 ? '✅' : '❌';
console.log(`${status} Zkontrolováno ${files.length} skladeb, ${toneCount} tónů celkem`);
if (warningCount > 0) {
  console.log(`⚠️  Varování: ${warningCount}`);
}
if (errorCount > 0) {
  console.error(`Chyb: ${errorCount}`);
  process.exit(1);
}
