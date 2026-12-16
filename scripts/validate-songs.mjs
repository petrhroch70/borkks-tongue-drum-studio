import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Pravidla jsou sdílená s editorem skladeb v prohlížeči – viz src/lib/songSchema.mjs.
import { validateSongData } from '../src/lib/songSchema.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SONGS_DIR = path.join(ROOT, 'src', 'data', 'songs');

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

  const expectedSlug = file.replace(/^\d+-/, '').replace(/\.json$/, '');
  const res = validateSongData(data, { expectedSlug });
  res.errors.forEach((m) => error(`${file}: ${m}`));
  res.warnings.forEach((m) => warn(`${file}: ${m}`));
  toneCount += res.toneCount;

  // duplicitní slug napříč soubory
  if (typeof data.slug === 'string' && data.slug) {
    if (slugs.has(data.slug)) error(`${file}: Duplicitní slug "${data.slug}"`);
    slugs.add(data.slug);
  }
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
