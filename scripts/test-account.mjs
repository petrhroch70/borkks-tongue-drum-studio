/** Testy sloučení postupu. Spuštění: node scripts/test-account.mjs */
import assert from 'node:assert/strict';
import { mergeProgress } from '../src/lib/progressMerge.mjs';

const settings = { skin: 'gaming', timbre: 'mallet', labelMode: 'numbers', mirrored: false, speed: 1, loop: true, metronome: false };
const p = (mastered = [], userSongs = [], at = 0, s = {}) => ({ v: 1, mastered, userSongs, settings: { ...settings, ...s }, settingsUpdatedAt: at });
let n = 0;
const t = (name, fn) => { fn(); n++; console.log(`  ok  ${name}`); };

t('první přihlášení: prázdný server převezme místní postup', () => {
  const l = p(['a']);
  assert.deepEqual(mergeProgress(null, l, null), l);
});
t('první přihlášení na dalším zařízení: sjednocení obou', () => {
  assert.deepEqual(mergeProgress(null, p(['a']), p(['b'])).mastered.sort(), ['a', 'b']);
});
t('odebrané „zvládnuto“ se nevrátí ze serveru ani z druhého zařízení', () => {
  assert.deepEqual(mergeProgress(p(['a', 'b']), p(['b']), p(['a', 'b'])).mastered, ['b']);
  assert.deepEqual(mergeProgress(p(['a', 'b']), p(['a', 'b']), p(['a'])).mastered, ['a']);
});
t('vlastní skladba: smazaná zmizí, nová zůstane, upravená vyhraje', () => {
  const a = { slug: 'a', bpm: 80 };
  const b = { slug: 'b', bpm: 90 };
  assert.deepEqual(mergeProgress(p([], [a]), p([], []), p([], [a])).userSongs, []);
  assert.deepEqual(mergeProgress(p([], [a]), p([], [a, b]), p([], [a])).userSongs, [a, b]);
  assert.deepEqual(mergeProgress(p([], [a]), p([], [a]), p([], [{ slug: 'a', bpm: 99 }])).userSongs, [{ slug: 'a', bpm: 99 }]);
  assert.deepEqual(mergeProgress(p([], [a]), p([], [{ slug: 'a', bpm: 70 }]), p([], [a])).userSongs, [{ slug: 'a', bpm: 70 }]);
});
t('smazání na jednom a úprava na druhém zařízení: úprava se neztratí', () => {
  const a = { slug: 'a', bpm: 80 };
  assert.deepEqual(mergeProgress(p([], [a]), p([], []), p([], [{ slug: 'a', bpm: 99 }])).userSongs, [{ slug: 'a', bpm: 99 }]);
});
t('nastavení: vyhrává novější', () => {
  assert.equal(mergeProgress(null, p([], [], 5, { skin: 'ozzy' }), p([], [], 9, { skin: 'astral' })).settings.skin, 'astral');
  assert.equal(mergeProgress(null, p([], [], 10, { skin: 'ozzy' }), p([], [], 9, { skin: 'astral' })).settings.skin, 'ozzy');
});
console.log(`Účty: ${n} testů prošlo.`);
