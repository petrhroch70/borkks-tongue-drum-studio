import { describe, expect, it } from 'vitest';
import { VALID_TOKENS } from '../../lib/drumConfig';
import { DUOLINGO_CURRICULUM, scheduleCurriculumLesson } from '../learn/curriculumLibrary';
import cs from '../../locales/cs.json';
import en from '../../locales/en.json';

function lookupKey(obj: Record<string, unknown>, dotPath: string): unknown {
  return dotPath.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object' && part in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[part];
    }
    return undefined;
  }, obj);
}

describe('Duolingo 5-chapter 20-lesson curriculum integrity', () => {
  it('contains exactly 20 uniquely numbered lessons evenly distributed across 5 chapters', () => {
    expect(DUOLINGO_CURRICULUM).toHaveLength(20);
    const numbers = DUOLINGO_CURRICULUM.map((l) => l.lessonNumber);
    expect(numbers).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));

    for (const ch of [1, 2, 3, 4, 5] as const) {
      const count = DUOLINGO_CURRICULUM.filter((l) => l.chapter === ch).length;
      expect(count).toBe(4);
    }
  });

  it('uses ONLY valid Shamann 14" 15-note C major tokens in every single event (including chords)', () => {
    for (const lesson of DUOLINGO_CURRICULUM) {
      expect(lesson.bpm).toBeGreaterThanOrEqual(50);
      expect(lesson.bpm).toBeLessThanOrEqual(160);
      expect(lesson.events.length).toBeGreaterThanOrEqual(10);

      for (const evt of lesson.events) {
        expect(evt.tokens.length).toBeGreaterThanOrEqual(1);
        expect(evt.tokens.length).toBeLessThanOrEqual(2);
        expect(evt.duration).toBeGreaterThan(0);
        for (const tok of evt.tokens) {
          expect(
            VALID_TOKENS.has(tok),
            `Invalid token "${tok}" in lesson ${lesson.id}`
          ).toBe(true);
        }
      }

      const sched = scheduleCurriculumLesson(lesson);
      expect(sched.totalSec).toBeGreaterThan(5);
    }
  });

  it('includes two-mallet simultaneous chord hits in Chapter 4', () => {
    const ch4 = DUOLINGO_CURRICULUM.filter((l) => l.chapter === 4);
    for (const lesson of ch4) {
      const chordCount = lesson.events.filter((e) => e.tokens.length === 2).length;
      expect(chordCount).toBeGreaterThanOrEqual(3);
    }
  });

  it('has localized titles and teacher tips in both cs.json and en.json', () => {
    for (const lesson of DUOLINGO_CURRICULUM) {
      const csTitle = lookupKey(cs as Record<string, unknown>, lesson.titleKey);
      const enTitle = lookupKey(en as Record<string, unknown>, lesson.titleKey);
      const csTip = lookupKey(cs as Record<string, unknown>, lesson.tipKey);
      const enTip = lookupKey(en as Record<string, unknown>, lesson.tipKey);

      expect(typeof csTitle).toBe('string');
      expect((csTitle as string).trim().length).toBeGreaterThan(2);
      expect(typeof enTitle).toBe('string');
      expect((enTitle as string).trim().length).toBeGreaterThan(2);
      expect(typeof csTip).toBe('string');
      expect((csTip as string).trim().length).toBeGreaterThan(10);
      expect(typeof enTip).toBe('string');
      expect((enTip as string).trim().length).toBeGreaterThan(10);
    }
  });
});
