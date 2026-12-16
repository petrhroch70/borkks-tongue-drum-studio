import fs from 'node:fs';
import path from 'node:path';

const SONGS_DIR = path.resolve('src/data/songs');
const VALID_NOTES = new Set([
  '3.', '4.', '5.', '6.', '7.',
  '1', '2', '3', '4', '5', '6', '7',
  '1°', '2°', '3°'
]);
const VALID_CATEGORIES = new Set(['hry', 'filmy', 'rock']);

const files = fs.readdirSync(SONGS_DIR).filter((f) => f.endsWith('.json'));
let hasError = false;
const slugs = new Set();

for (const file of files) {
  const fullPath = path.join(SONGS_DIR, file);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  } catch (err) {
    console.error(`❌ ${file}: Neplatný JSON (${err.message})`);
    hasError = true;
    continue;
  }

  if (!data.slug || slugs.has(data.slug)) {
    console.error(`❌ ${file}: Chybějící nebo duplicitní slug "${data.slug}"`);
    hasError = true;
  }
  slugs.add(data.slug);

  if (!VALID_CATEGORIES.has(data.category)) {
    console.error(`❌ ${file}: Neplatná kategorie "${data.category}" (povoleno: hry, filmy, rock)`);
    hasError = true;
  }

  if (![1, 2, 3].includes(data.difficulty)) {
    console.error(`❌ ${file}: Obtížnost musí být 1, 2 nebo 3`);
    hasError = true;
  }

  if (!Array.isArray(data.notes) || data.notes.length === 0) {
    console.error(`❌ ${file}: Pole "notes" nesmí být prázdné`);
    hasError = true;
    continue;
  }

  data.notes.forEach((n, idx) => {
    if (!VALID_NOTES.has(n.note)) {
      console.error(
        `❌ ${file} [tón #${idx + 1}]: Nepovolený tón "${n.note}". Buben Shamann 14" má pouze: ${[...VALID_NOTES].join(', ')}`
      );
      hasError = true;
    }
    if (typeof n.duration !== 'number' || n.duration <= 0) {
      console.error(`❌ ${file} [tón #${idx + 1}]: Neplatná délka "${n.duration}"`);
      hasError = true;
    }
  });
}

if (hasError) {
  process.exit(1);
}

console.log(`✅ Ověřeno ${files.length} skladeb pro Shamann 14" (E3–E5). Vše v pořádku.`);
