import type { NoteToken } from '../../lib/drumConfig';

export type CurriculumChapterId = 1 | 2 | 3 | 4 | 5;

export interface CurriculumEvent {
  /** 1 jazýček (melodie) nebo 2 jazýčky najednou (souzvuk / obě paličky). */
  tokens: NoteToken[];
  /** Délka v dobách (beats). */
  duration: number;
}

export interface CurriculumLesson {
  id: string;
  lessonNumber: number;
  chapter: CurriculumChapterId;
  titleKey: string;
  tipKey: string;
  artist: string;
  keyLabel: 'C dur' | 'A moll';
  bpm: number;
  difficulty: 1 | 2 | 3;
  isPublicDomain: boolean;
  events: CurriculumEvent[];
}

export interface ChapterMeta {
  id: CurriculumChapterId;
  color: string;
  badgeClass: string;
  borderClass: string;
  titleKey: string;
  subtitleKey: string;
}

export const CURRICULUM_CHAPTERS: readonly ChapterMeta[] = [
  {
    id: 1,
    color: '#22d3ee',
    badgeClass: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
    borderClass: 'border-cyan-500/35',
    titleKey: 'duolingo.chapters.c1.title',
    subtitleKey: 'duolingo.chapters.c1.subtitle',
  },
  {
    id: 2,
    color: '#a855f7',
    badgeClass: 'border-purple-400/50 bg-purple-500/15 text-purple-200',
    borderClass: 'border-purple-500/35',
    titleKey: 'duolingo.chapters.c2.title',
    subtitleKey: 'duolingo.chapters.c2.subtitle',
  },
  {
    id: 3,
    color: '#f97316',
    badgeClass: 'border-orange-400/50 bg-orange-500/15 text-orange-200',
    borderClass: 'border-orange-500/35',
    titleKey: 'duolingo.chapters.c3.title',
    subtitleKey: 'duolingo.chapters.c3.subtitle',
  },
  {
    id: 4,
    color: '#ec4899',
    badgeClass: 'border-pink-400/50 bg-pink-500/15 text-pink-200',
    borderClass: 'border-pink-500/35',
    titleKey: 'duolingo.chapters.c4.title',
    subtitleKey: 'duolingo.chapters.c4.subtitle',
  },
  {
    id: 5,
    color: '#facc15',
    badgeClass: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
    borderClass: 'border-amber-500/35',
    titleKey: 'duolingo.chapters.c5.title',
    subtitleKey: 'duolingo.chapters.c5.subtitle',
  },
];

/** Helper pro čitelný zápis sekvencí jednoho tónu. */
function ev(tokens: NoteToken | NoteToken[], duration = 1): CurriculumEvent {
  return {
    tokens: Array.isArray(tokens) ? tokens : [tokens],
    duration,
  };
}

/**
 * 20 ručně aranžovaných lekcí v 5 kapitolách přesně pro 15tónový Shamann 14″ C dur (E3–E5).
 * 100 % právně čisté (Public Domain, lidové melodie, harmonické postupy a autorské etudy).
 */
export const DUOLINGO_CURRICULUM: readonly CurriculumLesson[] = [
  // =========================================================================
  // KAPITOLA 1 — První 4 jazýčky (Rozehřátí & okamžitý úspěch)
  // =========================================================================
  {
    id: 'lesson-01-first-steps',
    lessonNumber: 1,
    chapter: 1,
    titleKey: 'duolingo.lessons.l01.title',
    tipKey: 'duolingo.lessons.l01.tip',
    artist: 'Rozehřátí L / P',
    keyLabel: 'C dur',
    bpm: 78,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('1'), ev('2'), ev('3'), ev('5', 2),
      ev('5'), ev('3'), ev('2'), ev('1', 2),
      ev('1'), ev('3'), ev('2'), ev('5'),
      ev('3'), ev('2'), ev('1', 2),
    ],
  },
  {
    id: 'lesson-02-ode-to-joy',
    lessonNumber: 2,
    chapter: 1,
    titleKey: 'duolingo.lessons.l02.title',
    tipKey: 'duolingo.lessons.l02.tip',
    artist: 'Ludwig van Beethoven',
    keyLabel: 'C dur',
    bpm: 96,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('3'), ev('3'), ev('4'), ev('5'),
      ev('5'), ev('4'), ev('3'), ev('2'),
      ev('1'), ev('1'), ev('2'), ev('3'),
      ev('3', 1.5), ev('2', 0.5), ev('2', 2),
      ev('3'), ev('3'), ev('4'), ev('5'),
      ev('5'), ev('4'), ev('3'), ev('2'),
      ev('1'), ev('1'), ev('2'), ev('3'),
      ev('2', 1.5), ev('1', 0.5), ev('1', 2),
    ],
  },
  {
    id: 'lesson-03-jingle-bells',
    lessonNumber: 3,
    chapter: 1,
    titleKey: 'duolingo.lessons.l03.title',
    tipKey: 'duolingo.lessons.l03.tip',
    artist: 'James Lord Pierpont',
    keyLabel: 'C dur',
    bpm: 108,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('3'), ev('3'), ev('3', 2),
      ev('3'), ev('3'), ev('3', 2),
      ev('3'), ev('5'), ev('1', 1.5), ev('2', 0.5),
      ev('3', 4),
      ev('4'), ev('4'), ev('4', 1.5), ev('4', 0.5),
      ev('4'), ev('3'), ev('3'), ev('3', 0.5), ev('3', 0.5),
      ev('3'), ev('2'), ev('2'), ev('3'),
      ev('2', 2), ev('5', 2),
    ],
  },
  {
    id: 'lesson-04-ovcaci',
    lessonNumber: 4,
    chapter: 1,
    titleKey: 'duolingo.lessons.l04.title',
    tipKey: 'duolingo.lessons.l04.tip',
    artist: 'Česká lidová',
    keyLabel: 'C dur',
    bpm: 98,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('1'), ev('3'), ev('5', 2),
      ev('1'), ev('3'), ev('5', 2),
      ev('6'), ev('5'), ev('4'), ev('3'),
      ev('2', 2), ev('1', 2),
      ev('5'), ev('5'), ev('4', 2),
      ev('4'), ev('4'), ev('3', 2),
      ev('2'), ev('2'), ev('3'), ev('2'),
      ev('1', 4),
    ],
  },

  // =========================================================================
  // KAPITOLA 2 — Známé melodie a filmová atmosféra
  // =========================================================================
  {
    id: 'lesson-05-bella-ciao',
    lessonNumber: 5,
    chapter: 2,
    titleKey: 'duolingo.lessons.l05.title',
    tipKey: 'duolingo.lessons.l05.tip',
    artist: 'Italská lidová',
    keyLabel: 'A moll',
    bpm: 112,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('3.', 0.5), ev('6.', 0.5), ev('7.', 0.5), ev('1', 0.5), ev('6.', 2),
      ev('3.', 0.5), ev('6.', 0.5), ev('7.', 0.5), ev('1', 0.5), ev('6.', 2),
      ev('3.', 0.5), ev('6.', 0.5), ev('7.', 0.5), ev('1', 1), ev('7.', 0.5), ev('6.', 0.5),
      ev('1', 1), ev('7.', 0.5), ev('6.', 0.5), ev('3', 1), ev('3', 1), ev('3', 1),
      ev('2', 0.5), ev('3', 0.5), ev('4', 1), ev('4', 2),
      ev('4', 0.5), ev('3', 0.5), ev('2', 0.5), ev('4', 0.5), ev('3', 2),
      ev('3', 0.5), ev('2', 0.5), ev('1', 0.5), ev('7.', 0.5), ev('3', 1), ev('1', 1),
      ev('7.', 1), ev('6.', 3),
    ],
  },
  {
    id: 'lesson-06-amazing-grace',
    lessonNumber: 6,
    chapter: 2,
    titleKey: 'duolingo.lessons.l06.title',
    tipKey: 'duolingo.lessons.l06.tip',
    artist: 'Tradiční hymna',
    keyLabel: 'C dur',
    bpm: 78,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('5.', 1), ev('1', 2), ev('3', 0.5), ev('1', 0.5),
      ev('3', 2), ev('2', 1), ev('1', 2), ev('6.', 1), ev('5.', 2),
      ev('5.', 1), ev('1', 2), ev('3', 0.5), ev('1', 0.5),
      ev('3', 2), ev('2', 1), ev('5', 3),
      ev('3', 1), ev('5', 1.5), ev('3', 0.5), ev('5', 1), ev('3', 1), ev('1', 2),
      ev('5.', 1), ev('6.', 1.5), ev('1', 0.5), ev('1', 1), ev('6.', 1), ev('5.', 2),
      ev('5.', 1), ev('1', 2), ev('3', 0.5), ev('1', 0.5),
      ev('3', 2), ev('2', 1), ev('1', 3),
    ],
  },
  {
    id: 'lesson-07-scarborough-fair',
    lessonNumber: 7,
    chapter: 2,
    titleKey: 'duolingo.lessons.l07.title',
    tipKey: 'duolingo.lessons.l07.tip',
    artist: 'Anglická balada',
    keyLabel: 'A moll',
    bpm: 84,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev('6.', 2), ev('6.', 1), ev('3', 2), ev('3', 1),
      ev('2', 1), ev('3', 1), ev('2', 1), ev('6.', 3),
      ev('3', 1), ev('5', 2), ev('6', 1), ev('5', 1), ev('4', 1),
      ev('3', 1), ev('2', 1), ev('3', 3),
      ev('6', 2), ev('6', 1), ev('6', 1), ev('5', 1), ev('3', 1),
      ev('2', 1), ev('1', 1), ev('6.', 3),
      ev('6.', 1), ev('5', 2), ev('3', 1), ev('2', 1), ev('1', 1),
      ev('7.', 1), ev('6.', 4),
    ],
  },
  {
    id: 'lesson-08-greensleeves',
    lessonNumber: 8,
    chapter: 2,
    titleKey: 'duolingo.lessons.l08.title',
    tipKey: 'duolingo.lessons.l08.tip',
    artist: 'Tradiční anglická',
    keyLabel: 'A moll',
    bpm: 88,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev('6.', 1), ev('1', 2), ev('2', 1), ev('3', 1.5), ev('4', 0.5), ev('3', 1),
      ev('2', 2), ev('7.', 1), ev('5.', 1.5), ev('6.', 0.5), ev('7.', 1),
      ev('1', 2), ev('6.', 1), ev('6.', 1.5), ev('5.', 0.5), ev('6.', 1),
      ev('7.', 2), ev('5.', 1), ev('3.', 2),
      ev('6.', 1), ev('1', 2), ev('2', 1), ev('3', 1.5), ev('4', 0.5), ev('3', 1),
      ev('2', 2), ev('7.', 1), ev('5.', 1.5), ev('6.', 0.5), ev('7.', 1),
      ev('1', 1.5), ev('7.', 0.5), ev('6.', 1), ev('6.', 1), ev('5.', 1), ev('6.', 3),
    ],
  },

  // =========================================================================
  // KAPITOLA 3 — Pop & Rock rytmy na Tongue Drum
  // =========================================================================
  {
    id: 'lesson-09-magic-pop-chords',
    lessonNumber: 9,
    chapter: 3,
    titleKey: 'duolingo.lessons.l09.title',
    tipKey: 'duolingo.lessons.l09.tip',
    artist: 'Pop progres I–V–vi–IV',
    keyLabel: 'C dur',
    bpm: 98,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('1'), ev('3'), ev('5'), ev('1°'),
      ev('5.'), ev('7.'), ev('2'), ev('5'),
      ev('6.'), ev('1'), ev('3'), ev('6'),
      ev('4.'), ev('6.'), ev('1'), ev('4'),
      ev('1'), ev('3'), ev('5'), ev('1°'),
      ev('5.'), ev('7.'), ev('2'), ev('5'),
      ev('6.'), ev('1'), ev('3'), ev('6'),
      ev('4.'), ev('6.'), ev('1'), ev('1°', 2),
    ],
  },
  {
    id: 'lesson-10-pachelbel-canon',
    lessonNumber: 10,
    chapter: 3,
    titleKey: 'duolingo.lessons.l10.title',
    tipKey: 'duolingo.lessons.l10.tip',
    artist: 'Johann Pachelbel',
    keyLabel: 'C dur',
    bpm: 82,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev('1', 2), ev('5.', 2), ev('6.', 2), ev('3.', 2),
      ev('4.', 2), ev('1', 2), ev('4.', 2), ev('5.', 2),
      ev('3', 2), ev('2', 2), ev('1', 2), ev('7.', 2),
      ev('6.', 2), ev('5.', 2), ev('6.', 2), ev('7.', 2),
      ev('1'), ev('5'), ev('3'), ev('5'),
      ev('6'), ev('3'), ev('4'), ev('1'),
      ev('4'), ev('1'), ev('5'), ev('2'),
      ev('1', 4),
    ],
  },
  {
    id: 'lesson-11-when-the-saints',
    lessonNumber: 11,
    chapter: 3,
    titleKey: 'duolingo.lessons.l11.title',
    tipKey: 'duolingo.lessons.l11.tip',
    artist: 'Tradiční spirituál',
    keyLabel: 'C dur',
    bpm: 112,
    difficulty: 1,
    isPublicDomain: true,
    events: [
      ev('1', 0.5), ev('3', 0.5), ev('4', 0.5), ev('5', 2.5),
      ev('1', 0.5), ev('3', 0.5), ev('4', 0.5), ev('5', 2.5),
      ev('1', 0.5), ev('3', 0.5), ev('4', 0.5), ev('5', 2),
      ev('3', 1), ev('1', 1), ev('3', 1), ev('2', 2.5),
      ev('3', 0.5), ev('3', 0.5), ev('2', 0.5), ev('1', 1.5),
      ev('1', 0.5), ev('3', 1), ev('5', 1), ev('5', 0.5), ev('4', 2),
      ev('3', 0.5), ev('4', 0.5), ev('5', 1), ev('3', 1), ev('1', 1), ev('2', 1), ev('1', 3),
    ],
  },
  {
    id: 'lesson-12-arpeggio-groove',
    lessonNumber: 12,
    chapter: 3,
    titleKey: 'duolingo.lessons.l12.title',
    tipKey: 'duolingo.lessons.l12.tip',
    artist: 'Ambientní groove',
    keyLabel: 'C dur',
    bpm: 92,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev('3.', 0.5), ev('1', 0.5), ev('3', 0.5), ev('5', 0.5), ev('1°', 0.5), ev('5', 0.5), ev('3', 0.5), ev('1', 0.5),
      ev('6.', 0.5), ev('1', 0.5), ev('3', 0.5), ev('6', 0.5), ev('1°', 0.5), ev('6', 0.5), ev('3', 0.5), ev('1', 0.5),
      ev('4.', 0.5), ev('1', 0.5), ev('4', 0.5), ev('6', 0.5), ev('1°', 0.5), ev('6', 0.5), ev('4', 0.5), ev('1', 0.5),
      ev('5.', 0.5), ev('2', 0.5), ev('5', 0.5), ev('7', 0.5), ev('2°', 0.5), ev('7', 0.5), ev('5', 0.5), ev('2', 0.5),
      ev(['3.', '1°'], 4),
    ],
  },

  // =========================================================================
  // KAPITOLA 4 — Slavné melodie oběma paličkami (rytmus & akordy — 2 jazýčky najednou!)
  // =========================================================================
  {
    id: 'lesson-13-tetris',
    lessonNumber: 13,
    chapter: 4,
    titleKey: 'duolingo.lessons.l13.title',
    tipKey: 'duolingo.lessons.l13.tip',
    artist: 'Korobeiniki (lidová)',
    keyLabel: 'A moll',
    bpm: 120,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev(['3', '3.'], 1), ev('7', 0.5), ev('1°', 0.5), ev('2°', 1), ev('1°', 0.5), ev('7', 0.5),
      ev(['6', '6.'], 1), ev('6', 0.5), ev('1°', 0.5), ev('3°', 1), ev('2°', 0.5), ev('1°', 0.5),
      ev(['7', '5.'], 1.5), ev('1°', 0.5), ev('2°', 1), ev('3°', 1),
      ev(['1°', '6.'], 1), ev('6', 1), ev('6', 2),
      ev(['2°', '5.'], 1), ev('2°', 0.5), ev('3°', 0.5), ev('2°', 1), ev('1°', 0.5), ev('7', 0.5),
      ev(['1°', '6.'], 1.5), ev('6', 0.5), ev('1°', 1), ev('7', 0.5), ev('6', 0.5),
      ev(['7', '3.'], 1.5), ev('1°', 0.5), ev('2°', 1), ev('3°', 1),
      ev(['6', '6.'], 2), ev(['3.', '6.'], 2),
    ],
  },
  {
    id: 'lesson-14-swan-lake',
    lessonNumber: 14,
    chapter: 4,
    titleKey: 'duolingo.lessons.l14.title',
    tipKey: 'duolingo.lessons.l14.tip',
    artist: 'P. I. Čajkovskij',
    keyLabel: 'A moll',
    bpm: 84,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev(['3', '6.'], 2), ev('6', 0.5), ev('7', 0.5), ev('1°', 0.5), ev('2°', 0.5),
      ev(['3°', '6.'], 1.5), ev('1°', 0.5), ev(['3°', '6.'], 1.5), ev('1°', 0.5),
      ev(['3°', '4.'], 1.5), ev('6', 0.5), ev('1°', 1), ev('6', 1),
      ev(['4', '4.'], 1), ev('6', 1), ev(['3', '6.'], 2),
      ev(['3', '3.'], 2), ev('6', 0.5), ev('7', 0.5), ev('1°', 0.5), ev('2°', 0.5),
      ev(['3°', '6.'], 1.5), ev('1°', 0.5), ev(['3°', '6.'], 1.5), ev('1°', 0.5),
      ev(['2°', '5.'], 1), ev('1°', 1), ev('7', 1), ev('6', 1),
      ev(['6.', '3'], 4),
    ],
  },
  {
    id: 'lesson-15-carol-of-the-bells',
    lessonNumber: 15,
    chapter: 4,
    titleKey: 'duolingo.lessons.l15.title',
    tipKey: 'duolingo.lessons.l15.tip',
    artist: 'Mykola Leontovyč',
    keyLabel: 'A moll',
    bpm: 118,
    difficulty: 3,
    isPublicDomain: true,
    events: [
      ev(['1', '6.'], 1), ev('7.', 0.5), ev('1', 0.5), ev('6.', 1),
      ev(['1', '6.'], 1), ev('7.', 0.5), ev('1', 0.5), ev('6.', 1),
      ev(['3', '6.'], 1), ev('2', 0.5), ev('3', 0.5), ev('1', 1),
      ev(['3', '3.'], 1), ev('2', 0.5), ev('3', 0.5), ev('1', 1),
      ev(['6', '6.'], 1), ev('5', 0.5), ev('6', 0.5), ev('3', 1),
      ev(['6', '4.'], 1), ev('5', 0.5), ev('6', 0.5), ev('3', 1),
      ev(['1°', '6.'], 1), ev('7', 0.5), ev('1°', 0.5), ev('6', 1),
      ev(['6.', '3'], 3),
    ],
  },
  {
    id: 'lesson-16-drunken-sailor',
    lessonNumber: 16,
    chapter: 4,
    titleKey: 'duolingo.lessons.l16.title',
    tipKey: 'duolingo.lessons.l16.tip',
    artist: 'Tradiční námořnická',
    keyLabel: 'A moll',
    bpm: 122,
    difficulty: 3,
    isPublicDomain: true,
    events: [
      ev(['6', '6.'], 1), ev('6', 0.5), ev('6', 0.5), ev('6', 1), ev('6', 0.5), ev('6', 0.5),
      ev(['6', '6.'], 1), ev('2', 1), ev('4', 1), ev('6', 1),
      ev(['5', '5.'], 1), ev('5', 0.5), ev('5', 0.5), ev('5', 1), ev('5', 0.5), ev('5', 0.5),
      ev(['5', '5.'], 1), ev('1', 1), ev('3', 1), ev('5', 1),
      ev(['6', '6.'], 1), ev('6', 0.5), ev('6', 0.5), ev('6', 1), ev('6', 0.5), ev('6', 0.5),
      ev(['6', '6.'], 1), ev('7', 1), ev('1°', 1), ev('2°', 1),
      ev(['1°', '6.'], 1), ev('6', 1), ev('5', 1), ev('3', 1),
      ev(['6.', '6'], 2), ev(['3.', '1°'], 2),
    ],
  },

  // =========================================================================
  // KAPITOLA 5 — Meditativní & koncertní mistrovství
  // =========================================================================
  {
    id: 'lesson-17-moonlight-flow',
    lessonNumber: 17,
    chapter: 5,
    titleKey: 'duolingo.lessons.l17.title',
    tipKey: 'duolingo.lessons.l17.tip',
    artist: 'Filmový ambient',
    keyLabel: 'A moll',
    bpm: 74,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev(['3.', '3'], 2), ev('6', 1), ev('1°', 1), ev('3°', 2), ev('2°', 1), ev('1°', 1),
      ev(['4.', '6'], 2), ev('1°', 1), ev('6', 1), ev('3', 2), ev('6', 1), ev('7', 1),
      ev(['5.', '5'], 2), ev('7', 1), ev('2°', 1), ev('1°', 2), ev('7', 1), ev('5', 1),
      ev(['6.', '1'], 2), ev('3', 1), ev('6', 1), ev(['6.', '1°'], 4),
    ],
  },
  {
    id: 'lesson-18-cathedral-resonance',
    lessonNumber: 18,
    chapter: 5,
    titleKey: 'duolingo.lessons.l18.title',
    tipKey: 'duolingo.lessons.l18.tip',
    artist: 'Meditativní etuda',
    keyLabel: 'C dur',
    bpm: 68,
    difficulty: 2,
    isPublicDomain: true,
    events: [
      ev(['3.', '1°'], 3), ev('5', 1), ev('3', 1), ev('1', 1),
      ev(['4.', '6'], 3), ev('1°', 1), ev('6', 1), ev('4', 1),
      ev(['5.', '7'], 3), ev('2°', 1), ev('7', 1), ev('5', 1),
      ev(['3.', '3°'], 3), ev('1°', 1), ev('5', 1), ev('3', 1),
      ev(['1', '1°'], 4),
    ],
  },
  {
    id: 'lesson-19-steel-rain-tremolo',
    lessonNumber: 19,
    chapter: 5,
    titleKey: 'duolingo.lessons.l19.title',
    tipKey: 'duolingo.lessons.l19.tip',
    artist: 'Tremolo etuda L/P',
    keyLabel: 'C dur',
    bpm: 104,
    difficulty: 3,
    isPublicDomain: true,
    events: [
      ev('1', 0.5), ev('5', 0.5), ev('1', 0.5), ev('5', 0.5),
      ev('2', 0.5), ev('6', 0.5), ev('2', 0.5), ev('6', 0.5),
      ev('3', 0.5), ev('7', 0.5), ev('3', 0.5), ev('7', 0.5),
      ev('4', 0.5), ev('1°', 0.5), ev('4', 0.5), ev('1°', 0.5),
      ev('5', 0.5), ev('2°', 0.5), ev('5', 0.5), ev('2°', 0.5),
      ev('6', 0.5), ev('3°', 0.5), ev('6', 0.5), ev('3°', 0.5),
      ev(['3.', '3°'], 2), ev(['1', '1°'], 2),
    ],
  },
  {
    id: 'lesson-20-concert-finale',
    lessonNumber: 20,
    chapter: 5,
    titleKey: 'duolingo.lessons.l20.title',
    tipKey: 'duolingo.lessons.l20.tip',
    artist: 'Koncertní finále',
    keyLabel: 'C dur',
    bpm: 90,
    difficulty: 3,
    isPublicDomain: true,
    events: [
      ev(['3.', '5'], 2), ev('1', 0.5), ev('3', 0.5), ev('5', 0.5), ev('1°', 0.5),
      ev(['3°', '1'], 2), ev('2°', 1), ev('1°', 1),
      ev(['6.', '6'], 1.5), ev('1°', 0.5), ev('7', 1), ev('6', 1),
      ev(['4.', '4'], 1.5), ev('6', 0.5), ev('5', 1), ev('4', 1),
      ev(['5.', '2'], 1), ev('5', 1), ev('7', 1), ev('2°', 1),
      ev(['1°', '3'], 2), ev('5', 0.5), ev('1°', 0.5), ev('3°', 1),
      ev(['3.', '3°'], 2), ev(['1', '1°'], 4),
    ],
  },
];

export function scheduleCurriculumLesson(lesson: CurriculumLesson): {
  items: Array<{
    index: number;
    tokens: NoteToken[];
    durationBeats: number;
    startSec: number;
    durationSec: number;
  }>;
  totalSec: number;
  totalBeats: number;
} {
  const beatSec = 60 / lesson.bpm;
  let curSec = 0;
  let curBeat = 0;
  const items = lesson.events.map((e, index) => {
    const startSec = curSec;
    const durationSec = e.duration * beatSec;
    curSec += durationSec;
    curBeat += e.duration;
    return {
      index,
      tokens: e.tokens,
      durationBeats: e.duration,
      startSec,
      durationSec,
    };
  });
  return { items, totalSec: curSec, totalBeats: curBeat };
}
