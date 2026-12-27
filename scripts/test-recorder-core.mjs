/**
 * Jednotkové testy jádra nahrávače (src/lib/quantize.ts, undoStack.ts, slug.ts, songDraft.ts).
 * TypeScript se přeloží přes esbuild (už je v závislostech Astra) – žádný další loader.
 * Spuštění: node scripts/test-recorder-core.mjs
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function load(file) {
  const out = await build({
    entryPoints: [path.join(ROOT, 'src', 'lib', file)],
    bundle: true,
    format: 'esm',
    write: false,
    platform: 'node',
    logLevel: 'silent'
  });
  const code = out.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}

const q = await load('quantize.ts');
const { UndoStack } = await load('undoStack.ts');
const { slugify, uniqueSlug } = await load('slug.ts');
const d = await load('songDraft.ts');
const schema = await import(pathToFileURL(path.join(ROOT, 'src', 'lib', 'songSchema.mjs')).href);

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log(`  ok  ${name}`);
};

// --- kvantizace ---
t('quantizeBeats: přesné hodnoty zůstanou', () => {
  for (const v of q.ALLOWED_DURATIONS) assert.equal(q.quantizeBeats(v), v);
});
t('quantizeBeats: nejbližší hodnota', () => {
  assert.equal(q.quantizeBeats(0.05), 0.25);
  assert.equal(q.quantizeBeats(0.4), 0.5);
  assert.equal(q.quantizeBeats(0.62), 0.5);
  assert.equal(q.quantizeBeats(0.63), 0.75);
  assert.equal(q.quantizeBeats(1.24), 1);
  assert.equal(q.quantizeBeats(1.26), 1.5);
  assert.equal(q.quantizeBeats(2.4), 2);
  assert.equal(q.quantizeBeats(2.6), 3);
  assert.equal(q.quantizeBeats(3.4), 3);
  assert.equal(q.quantizeBeats(3.6), 4);
  assert.equal(q.quantizeBeats(9), 4);
  assert.equal(q.quantizeBeats(NaN), 0.25);
  assert.equal(q.quantizeBeats(-1), 0.25);
});
t('onsetsToNotes: syntetické údery při 80 BPM (beat = 750 ms), s jitterem', () => {
  const beat = 60000 / 80;
  // délky v dobách: 1, 0.5, 0.5, 1.5, 2, 0.25, (poslední)
  const gaps = [1, 0.5, 0.5, 1.5, 2, 0.25];
  const jitter = [12, -20, 25, -15, 30, -10]; // ms
  const tokens = ['1', '3', '5', '1°', '6.', '2', '3.'];
  let time = 5000;
  const hits = [{ token: tokens[0], time }];
  gaps.forEach((g, i) => {
    time += g * beat + jitter[i];
    hits.push({ token: tokens[i + 1], time });
  });
  const notes = q.onsetsToNotes(hits, 80);
  assert.deepEqual(notes.map((x) => x.note), tokens);
  assert.deepEqual(notes.map((x) => x.duration), [1, 0.5, 0.5, 1.5, 2, 0.25, 2]);
});
t('onsetsToNotes: řazení, jeden úder, prázdný vstup, jiné BPM', () => {
  assert.deepEqual(q.onsetsToNotes([], 80), []);
  assert.deepEqual(q.onsetsToNotes([{ token: '3', time: 1 }], 120), [{ note: '3', duration: 2 }]);
  const notes = q.onsetsToNotes(
    [
      { token: 'b', time: 1000 },
      { token: 'a', time: 0 }
    ],
    120 // beat 500 ms -> 1000 ms = 2 doby
  );
  assert.deepEqual(notes, [
    { note: 'a', duration: 2 },
    { note: 'b', duration: 2 }
  ]);
});

// --- undo ---
t('UndoStack: 25 kroků zpět a vpřed, limit', () => {
  const u = new UndoStack(100);
  let state = [];
  for (let i = 0; i < 25; i++) {
    u.record(state);
    state = [...state, i];
  }
  assert.equal(u.depth, 25);
  for (let i = 24; i >= 0; i--) {
    state = u.undo(state);
    assert.equal(state.length, i);
  }
  assert.equal(u.undo(state), undefined);
  state = u.redo(state);
  assert.equal(state.length, 1);
  u.record(state); // nová změna maže redo
  assert.equal(u.canRedo, false);
  const small = new UndoStack(3);
  for (let i = 0; i < 10; i++) small.record(i);
  assert.equal(small.depth, 3);
});

// --- slug ---
t('slugify: čeština, interpunkce, prázdné', () => {
  assert.equal(slugify('Příliš žluťoučký kůň'), 'prilis-zlutoucky-kun');
  assert.equal(slugify('  Sweden (Minecraft)!  '), 'sweden-minecraft');
  assert.equal(slugify('Ďábelské č. 1 – Ř'), 'dabelske-c-1-r');
  assert.equal(slugify('???'), 'moje-skladba');
  assert.ok(schema.SLUG_RE.test(slugify('Ať žije Šternberk 2026')));
  assert.equal(uniqueSlug('a', new Set(['a', 'a-2'])), 'a-3');
  assert.equal(uniqueSlug('b', new Set(['a'])), 'b');
});

// --- operace nad skladbou ---
t('songDraft: append / insert / replace / duration / delete (neměnně)', () => {
  const a = [{ note: '1', duration: 1 }];
  const b = d.appendNote(a, '3', 2);
  assert.equal(a.length, 1);
  assert.deepEqual(d.insertNote(b, 1, '5', 0.5).map((x) => x.note), ['1', '5', '3']);
  assert.deepEqual(d.replaceNote(b, 0, '7').map((x) => x.note), ['7', '3']);
  assert.equal(d.setNoteDuration(b, 1, 3)[1].duration, 3);
  assert.equal(d.setNoteDuration(b, 1, 5)[1].duration, 2, 'nepovolená délka se ignoruje');
  assert.deepEqual(d.deleteNote(b, 0).map((x) => x.note), ['3']);
});

// --- export vs. validátor ---
t('buildSong → JSON projde sdílenými pravidly (a názvem souboru NN-slug)', () => {
  const meta = { ...d.emptyMeta(), title: 'Moje první píseň', youtubeId: 'dQw4w9WgXcQ' };
  assert.deepEqual(d.validateMeta(meta), {});
  const song = d.buildSong(meta, [{ note: '3.', duration: 1 }, { note: '1°', duration: 2 }], 'moje-prvni-pisen');
  const parsed = d.parseSongJson(d.songToJson(song));
  assert.ok(parsed.ok, JSON.stringify(parsed));
  const r = schema.validateSongData(JSON.parse(d.songToJson(song)), { expectedSlug: 'moje-prvni-pisen' });
  assert.deepEqual(r.errors, []);
  assert.equal(d.exportFileName(song), 'moje-prvni-pisen.json');
});
t('validateMeta: povinný název, BPM, youtubeId', () => {
  const e = d.validateMeta({ ...d.emptyMeta(), title: ' ', bpm: 300, youtubeId: 'short' });
  assert.ok(e.title && e.bpm && e.youtubeId);
});
t('parseSongJson: odmítne špatný JSON, tón, prázdné noty', () => {
  assert.equal(d.parseSongJson('{').ok, false);
  const good = d.buildSong({ ...d.emptyMeta(), title: 'X' }, [{ note: '1', duration: 1 }], 'x');
  assert.equal(d.parseSongJson(JSON.stringify({ ...good, notes: [] })).ok, false);
  assert.equal(d.parseSongJson(JSON.stringify({ ...good, notes: [{ note: '8', duration: 1 }] })).ok, false);
  assert.equal(d.parseSongJson(JSON.stringify({ ...good, bpm: 10 })).ok, false);
});

console.log(`\n${n} testů prošlo`);
