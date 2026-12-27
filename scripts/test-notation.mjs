/**
 * Testy importu not z textu (src/lib/notationImport.ts).
 * Používají jen stupnice, rozložené akordy a náhodné syntetické řady – žádné skutečné melodie.
 * Spuštění: node scripts/test-notation.mjs
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = await build({
  entryPoints: [path.join(ROOT, 'src', 'lib', 'notationImport.ts')],
  bundle: true,
  format: 'esm',
  write: false,
  platform: 'node',
  logLevel: 'silent'
});
const N = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
const schema = await import(pathToFileURL(path.join(ROOT, 'src', 'lib', 'songSchema.mjs')).href);

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log(`  ok  ${name}`);
};
const midis = (r) => r.notes.map((x) => x.midi);
const durs = (r) => r.notes.map((x) => x.duration);
const C_MAJOR = [60, 62, 64, 65, 67, 69, 71, 72];
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11, 12];
const scale = (root) => MAJOR_STEPS.map((s) => root + s);
const asNotes = (arr) => arr.map((midi) => ({ midi, duration: 1 }));

// --- číslovaný zápis ---
t('jianpu: stupnice 1 2 3 4 5 6 7 1°', () => {
  const r = N.parse('1 2 3 4 5 6 7 1°');
  assert.deepEqual(midis(r), C_MAJOR);
  assert.equal(r.format, 'jianpu');
  assert.deepEqual(r.warnings, []);
});
t('jianpu: značky oktáv níž (. _ , i tečka před číslicí)', () => {
  assert.deepEqual(midis(N.parse('5. 5_ .5')), [55, 55, 55]);
  assert.deepEqual(midis(N.parse('5,6,7,')), [55, 57, 59], 'čárky bez mezer jsou značky');
  assert.deepEqual(midis(N.parse('5, 6, 7')), [67, 69, 71], 'čárka s mezerou je oddělovač');
  assert.deepEqual(midis(N.parse('1..')), [36]);
});
t('jianpu: značky oktáv výš (° \' ’ ˙ * ^ ¹, i před číslicí)', () => {
  for (const s of ['1°', "1'", '1’', '1˙', '1*', '1^', '1¹', '˙1']) assert.deepEqual(midis(N.parse(s)), [72], s);
  assert.deepEqual(midis(N.parse("1''")), [84]);
});
t('jianpu: délky pomlčkami a výslovně', () => {
  assert.deepEqual(durs(N.parse('5 - - - 3 -')), [4, 2]);
  assert.deepEqual(durs(N.parse('5-- 3')), [3, 1]);
  assert.deepEqual(durs(N.parse('5:2 3.:0.5 4:0,25 1:1.5')), [2, 0.5, 0.25, 1.5]);
  assert.deepEqual(midis(N.parse('3.:0.5')), [64 - 12]);
  assert.deepEqual(durs(N.parse('5:2 -')), [2], 'výslovná délka se pomlčkou nemění');
});
t('jianpu: délky se kvantizují a trvání nad 4 se ořízne', () => {
  const r = N.parse('5:2.4 1:9 2:0.1');
  assert.deepEqual(durs(r), [2, 4, 0.25]);
  assert.ok(r.warnings.some((w) => /zaokrouhlen/.test(w)));
});
t('jianpu: pomlka 0 prodlouží předchozí tón (rytmus drží); takty | se ignorují', () => {
  const r = N.parse('1 2 | 0 3 | 4');
  assert.deepEqual(midis(r), [60, 62, 64, 65]);
  assert.deepEqual(durs(r), [1, 2, 1, 1]);
  assert.ok(r.warnings.some((w) => /Pomlk/.test(w)));
  assert.deepEqual(durs(N.parse('1 0:2 2')), [3, 1]);
  assert.deepEqual(durs(N.parse('1 0 - - 2')), [4, 1]);
  assert.deepEqual(durs(N.parse('0 0 1 2')), [1, 1]);
  assert.ok(N.parse('0 1').warnings.some((w) => /začátku/.test(w)));
  assert.deepEqual(durs(N.parse('1:4 0:4 0:4 2')), [12, 1]);
  assert.deepEqual(midis(N.parse('1|2|3')), [60, 62, 64]);
});
t('jianpu: posuvky před číslicí', () => {
  assert.deepEqual(midis(N.parse('#4 #1° #5.')), [66, 73, 56]);
});
t('jianpu: kompaktní zápis bez mezer', () => {
  assert.deepEqual(midis(N.parse('12345671°')), C_MAJOR);
  assert.deepEqual(midis(N.parse('3.4.5.')), [52, 53, 55]);
});

// --- písmenný zápis ---
t('písmena: stupnice C4 D4 …', () => {
  const r = N.parse('C4 D4 E4 F4 G4 A4 B4 C5');
  assert.deepEqual(midis(r), C_MAJOR);
  assert.equal(r.format, 'letters');
  assert.equal(r.czechH, false);
});
t('písmena: křížky, bé, oktávy, malá písmena', () => {
  assert.deepEqual(midis(N.parse('F#3 Bb4 c#5 eb4 C♯4 D♭4')), [54, 70, 73, 63, 61, 61]);
});
t('písmena: bez oktávy = oktáva 4, oddělovače , ; / -', () => {
  assert.deepEqual(midis(N.parse('C D E')), [60, 62, 64]);
  assert.deepEqual(midis(N.parse('C4-D4-E4')), [60, 62, 64]);
  assert.deepEqual(midis(N.parse('C, D, E')), [60, 62, 64]);
  assert.deepEqual(midis(N.parse('C4;D4/E4')), [60, 62, 64]);
});
t('písmena: B bez H je H (59/71), s H v textu je B = Bb', () => {
  assert.deepEqual(midis(N.parse('A4 B4 C5')), [69, 71, 72]);
  const r = N.parse('H4 B4 A4');
  assert.deepEqual(midis(r), [71, 70, 69]);
  assert.equal(r.czechH, true);
  assert.deepEqual(midis(N.parse('b4 h4')), [70, 71]);
});
t('písmena: výslovná délka, pomlčka podlužuje jen jianpu', () => {
  assert.deepEqual(durs(N.parse('C4:2 D4:0,5 E4')), [2, 0.5, 1]);
  assert.deepEqual(durs(N.parse('C4 - D4 -')), [1, 1]);
});
t('smíšený zápis a víc řádků', () => {
  const r = N.parse('1 2 3\nC5 D5\n\n4 5');
  assert.equal(r.format, 'mixed');
  assert.deepEqual(midis(r), [60, 62, 64, 72, 74, 65, 67]);
});

// --- robustnost ---
t('text písně a neznámá slova se přeskočí bez výjimky', () => {
  const r = N.parse('Verš 1:\nTohle je jen text písně a nic víc\n1 2 3 slovo 4\n');
  assert.deepEqual(midis(r), [60, 62, 64, 65]);
  assert.ok(r.warnings.some((w) => /slovo/.test(w)));
  assert.ok(r.warnings.some((w) => /řádků/.test(w)));
});
t('odpad: prázdné, null, divné znaky, obří vstup – nikdy nevyhodí', () => {
  for (const s of ['', '   ', '\n\n', '||||', '-- - --', '8 9 x', '😀😀', '\u0000\u0001', '((((', ':::', '5:', '5:abc', '.....', ',,,,', 'C#b#4', 'H:', 'Z9']) {
    const r = N.parse(s);
    assert.ok(Array.isArray(r.notes) && Array.isArray(r.warnings), JSON.stringify(s));
  }
  assert.doesNotThrow(() => N.parse(null));
  assert.doesNotThrow(() => N.parse(undefined));
  assert.equal(N.parse('').format, 'none');
  const big = N.parse('1 '.repeat(20000));
  assert.equal(big.notes.length, N.MAX_IMPORT_NOTES);
});
t('fuzz: náhodné řetězce nikdy nevyhodí a vždy vrací platné tóny', () => {
  let seed = 12345;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const alphabet = '0123456789 .,_-:;|/\n°\'’˙*^¹#bABCDEFGHabcdefgh()xyz –—♯♭';
  for (let k = 0; k < 400; k++) {
    let s = '';
    const len = Math.floor(rnd() * 60);
    for (let i = 0; i < len; i++) s += alphabet[Math.floor(rnd() * alphabet.length)];
    const r = N.parse(s);
    for (const x of r.notes) {
      assert.ok(Number.isInteger(x.midi) && x.midi >= 0 && x.midi < 200, `${JSON.stringify(s)} → ${x.midi}`);
      assert.ok(schema.NICE_DURATIONS.has(x.duration));
    }
    const f = N.fitToDrum(r.notes);
    assert.equal(f.notes.length, r.notes.length);
  }
});
t('syntetické náhodné řady: zápis písmeny se rozparsuje zpět beze ztráty', () => {
  let seed = 777;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  for (let k = 0; k < 50; k++) {
    const src = Array.from({ length: 1 + Math.floor(rnd() * 30) }, () => ({
      midi: 36 + Math.floor(rnd() * 60),
      duration: [0.25, 0.5, 1, 2, 4][Math.floor(rnd() * 5)]
    }));
    const text = src.map((x) => `${names[x.midi % 12]}${Math.floor(x.midi / 12) - 1}:${x.duration}`).join(' ');
    assert.deepEqual(N.parse(text).notes, src);
  }
});

// --- přizpůsobení bubnu ---
const TOKENS_C = ['1', '2', '3', '4', '5', '6', '7', '1°'];
t('fitToDrum: stupnice C dur bez posunu, přesné tóny', () => {
  const f = N.fitToDrum(asNotes(C_MAJOR));
  assert.equal(f.shift, 0);
  assert.equal(f.exactCount, 8);
  assert.deepEqual(f.adjusted, []);
  assert.deepEqual(f.notes.map((x) => x.note), TOKENS_C);
});
t('fitToDrum: D dur se posune o −2', () => {
  const f = N.fitToDrum(asNotes(scale(62)));
  assert.equal(f.shift, -2);
  assert.equal(f.exactCount, 8);
  assert.deepEqual(f.notes.map((x) => x.note), TOKENS_C);
});
t('fitToDrum: A dur (A4–A5) se posune o −9, ne +3 (to by vyjelo z rozsahu)', () => {
  const f = N.fitToDrum(asNotes(scale(69)));
  assert.equal(f.shift, -9);
  assert.equal(f.exactCount, 8);
  assert.deepEqual(f.notes.map((x) => x.note), TOKENS_C);
});
t('fitToDrum: stupnice o oktávu výš/níž se vrátí do rozsahu (posun po oktávách)', () => {
  const f = N.fitToDrum(asNotes(scale(84)));
  assert.equal(f.shift, -12 * 2);
  assert.equal(f.exactCount, 8);
  const g = N.fitToDrum(asNotes(scale(48)));
  assert.equal(g.shift, 12, 'C3–C4: bez posunu sedí jen 5 tónů, s +12 všech 8');
  assert.equal(g.exactCount, 8);
});
t('fitToDrum: shodný počet zásahů → menší |posun|', () => {
  // C4 a G4 sedí na bubnu při posunech 0 i ±12; vyhrává 0
  assert.equal(N.fitToDrum(asNotes([60, 67])).shift, 0);
  // jediný tón mimo buben: ±1 dá zásah, při plné shodě se jde nahoru (C#4 → D4)
  assert.equal(N.fitToDrum(asNotes([61])).shift, 1);
});
t('fitToDrum: ruční posun se respektuje', () => {
  const f = N.fitToDrum(asNotes(scale(62)), { shift: 0 });
  assert.equal(f.shift, 0);
  assert.equal(f.exactCount, 6); // D4 E4 G4 A4 B4 D5 sedí, F#4 a C#5 ne
  assert.equal(f.adjusted.length, 2);
});
t('fitToDrum: mimo stupnici → nejbližší tón a hlášení (index, původní název, token)', () => {
  // C dur + jeden chromatický tón F#4 uprostřed
  const f = N.fitToDrum(asNotes([60, 62, 64, 66, 65, 67, 69, 71, 72]));
  assert.equal(f.shift, 0);
  assert.equal(f.exactCount, 8);
  assert.equal(f.adjusted.length, 1);
  assert.equal(f.adjusted[0].index, 3);
  assert.equal(f.adjusted[0].original, 'F#4');
  assert.ok(['4', '5'].includes(f.adjusted[0].token));
  assert.equal(f.notes[3].note, '4', 'při shodě vzdálenosti vyhrává nižší tón');
});
t('fitToDrum: tóny mimo rozsah se přitisknou ke krajům', () => {
  const f = N.fitToDrum(asNotes([20, 120]), { shift: 0 });
  assert.deepEqual(f.notes.map((x) => x.note), ['3.', '3°']);
  assert.equal(f.adjusted.length, 2);
  assert.equal(f.adjusted[0].original, 'G#0');
});
t('fitToDrum: výstup projde validátorem skladeb (tokeny i délky)', () => {
  let seed = 4242;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const src = Array.from({ length: 200 }, () => ({ midi: 20 + Math.floor(rnd() * 90), duration: rnd() * 6 }));
  const f = N.fitToDrum(src);
  assert.ok(f.shift >= N.MIN_SHIFT && f.shift <= N.MAX_SHIFT);
  for (const x of f.notes) {
    assert.ok(schema.VALID_NOTES.has(x.note));
    assert.ok(x.duration >= 0.25 && x.duration <= 16 && Math.abs(x.duration * 4 - Math.round(x.duration * 4)) < 1e-9);
  }
  assert.equal(f.exactCount + f.adjusted.length, 200);
});
t('fitToDrum: prázdný vstup', () => {
  const f = N.fitToDrum([]);
  assert.deepEqual(f, { notes: [], shift: 0, exactCount: 0, adjusted: [] });
});
t('parse → fitToDrum: stupnice D dur zapsaná číslicemi i písmeny dá stejný výsledek', () => {
  const a = N.fitToDrum(N.parse('D4 E4 F#4 G4 A4 B4 C#5 D5').notes);
  const b = N.fitToDrum(N.parse('2 3 4# 4 5 6 7 1°').notes);
  assert.equal(a.shift, -2);
  assert.deepEqual(a.notes.map((x) => x.note), TOKENS_C);
  assert.equal(b.notes.length, 7, 'neznámé „4#“ se přeskočí, zbytek se rozparsuje');
});
t('shiftLabel: česká množná čísla a znaménko mínus', () => {
  assert.equal(N.shiftLabel(0), 'bez posunu');
  assert.equal(N.shiftLabel(-1), 'posun o −1 půltón');
  assert.equal(N.shiftLabel(-3), 'posun o −3 půltóny');
  assert.equal(N.shiftLabel(5), 'posun o +5 půltónů');
});
t('noteName: české názvy (H, křížky)', () => {
  assert.equal(N.noteName(59), 'H3');
  assert.equal(N.noteName(61), 'C#4');
  assert.equal(N.noteName(52), 'E3');
});

console.log(`\n${n} testů prošlo`);
