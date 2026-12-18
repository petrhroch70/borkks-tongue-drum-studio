/**
 * Testy časování (src/lib/timeline.mjs): tick mřížka, trioly, pomlky jako čekání, mapa tempa.
 * Používají jen syntetická data. Spuštění: node scripts/test-timeline.mjs
 */
import assert from 'node:assert/strict';
import { PPQ, isOnGrid, toTicks, normalizeTempoMap, bpmAt, beatsToSeconds, buildTimeline } from '../src/lib/timeline.mjs';
import { validateSongData } from '../src/lib/songSchema.mjs';

let n = 0;
const t = (name, fn) => {
  fn();
  n++;
  console.log(`  ok  ${name}`);
};
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

t('mřížka: celé, 1/16, osminová trioly i šestinové trioly leží na ticích', () => {
  assert.equal(PPQ, 480);
  for (const d of [1, 0.5, 0.25, 0.75, 1.5, 2, 4, 1 / 3, 2 / 3, 1 / 6, 0.125, 0.333333]) assert.ok(isOnGrid(d), String(d));
  for (const d of [0, -1, NaN, 0.1234, 0.123]) assert.ok(!isOnGrid(d), String(d));
});
t('triola: 3 × 1/3 doby = přesně 1 doba (ticky)', () => {
  assert.equal(toTicks(1 / 3) * 3, PPQ);
  const { totalBeats } = buildTimeline([{ duration: 1 / 3 }, { duration: 1 / 3 }, { duration: 1 / 3 }], undefined, 120);
  close(totalBeats, 1);
});
t('konstantní tempo: 4 doby při 120 BPM = 2 s', () => {
  const tl = buildTimeline([{ duration: 2 }, { duration: 2 }], undefined, 120);
  close(tl.steps[0].seconds, 1);
  close(tl.steps.reduce((a, s) => a + s.seconds, 0), 2);
});
t('pomlka drží čas: tón s prodlouženou délkou posune další úder', () => {
  // 1 + pomlka 1 doba = tón s délkou 2 → další úder v čase 2 dob
  const tl = buildTimeline([{ duration: 2 }, { duration: 1 }], undefined, 60);
  close(tl.steps[1].startBeat, 2);
  close(tl.steps[0].seconds, 2);
});
t('mapa tempa 75→194: tón přes hranici se integruje, úder v novém tempu', () => {
  const map = [{ beat: 0, bpm: 75 }, { beat: 8, bpm: 194 }];
  const segs = normalizeTempoMap(map, 80);
  assert.equal(bpmAt(segs, 7.99), 75);
  assert.equal(bpmAt(segs, 8), 194);
  close(beatsToSeconds(segs, 0, 8), (8 * 60) / 75);
  close(beatsToSeconds(segs, 6, 10), (2 * 60) / 75 + (2 * 60) / 194);
  const tl = buildTimeline(Array.from({ length: 10 }, () => ({ duration: 1 })), map, 75);
  close(tl.steps[9].seconds, 60 / 194);
  assert.equal(tl.steps[9].bpm, 194);
  close(tl.steps.reduce((a, s) => a + s.seconds, 0), (8 * 60) / 75 + (2 * 60) / 194);
});
t('mapa tempa: bez mapy, nesetříděná, chybná', () => {
  assert.deepEqual(normalizeTempoMap(undefined, 90), [{ beat: 0, bpm: 90 }]);
  assert.deepEqual(normalizeTempoMap([{ beat: 4, bpm: 100 }, { beat: 0, bpm: 80 }], 90), [
    { beat: 0, bpm: 80 },
    { beat: 4, bpm: 100 }
  ]);
  assert.deepEqual(normalizeTempoMap([{ beat: 2, bpm: 100 }], 90), [{ beat: 0, bpm: 100 }, { beat: 2, bpm: 100 }]);
  assert.deepEqual(normalizeTempoMap([{ beat: 0, bpm: -5 }], 90), [{ beat: 0, bpm: 90 }]);
});
t('metronom: součet sekund souhlasí s doby×60/bpm pro každé tempo mapy', () => {
  const map = [{ beat: 0, bpm: 60 }, { beat: 2, bpm: 120 }, { beat: 4, bpm: 240 }];
  const tl = buildTimeline(Array.from({ length: 8 }, () => ({ duration: 1 })), map, 60);
  close(tl.steps.slice(0, 2).reduce((a, s) => a + s.seconds, 0), 2);
  close(tl.steps.slice(2, 4).reduce((a, s) => a + s.seconds, 0), 1);
  close(tl.steps.slice(4).reduce((a, s) => a + s.seconds, 0), 1);
});
t('validátor: v2 pole (tempoMap, status, deviations) a jemná mřížka', () => {
  const base = {
    slug: 'test-pisen', title: 'T', artist: 'A', key: 'C dur', tip: 't', youtubeSearch: '', youtubeId: '',
    bpm: 75, category: 'hry', difficulty: 1, chapters: [],
    notes: [{ note: '1', duration: 1 / 3 }, { note: '2', duration: 0.333333 }, { note: '3', duration: 5 }]
  };
  let r = validateSongData(base);
  assert.deepEqual(r.errors, []);
  r = validateSongData({ ...base, tempoMap: [{ beat: 0, bpm: 75 }, { beat: 8, bpm: 194 }], status: 'needs_review',
    deviations: [{ beat: 3, type: 'pitch', reason: 'ohyb', approved: false }] });
  assert.deepEqual(r.errors, []);
  assert.ok(validateSongData({ ...base, tempoMap: [{ beat: 1, bpm: 75 }] }).errors.length > 0);
  assert.ok(validateSongData({ ...base, tempoMap: [{ beat: 0, bpm: 75 }, { beat: 0, bpm: 90 }] }).errors.length > 0);
  assert.ok(validateSongData({ ...base, status: 'hotovo' }).errors.length > 0);
  assert.ok(validateSongData({ ...base, notes: [{ note: '1', duration: 0.1234 }] }).errors.length > 0);
  assert.ok(validateSongData({ ...base, deviations: [{ beat: 1, type: 'x' }] }).errors.length > 0);
});
console.log(`\n${n} testů prošlo.`);
