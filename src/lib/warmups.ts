import type { Song } from './songs';
import type { NoteToken } from './drumConfig';

function seq(spec: string): Song['notes'] {
  return spec.split(',').map((p) => {
    const [note, dur] = p.trim().split(':');
    return { note: note as NoteToken, duration: parseFloat(dur) };
  });
}

/** Tři rozcvičky z učebnice – cvičení, nikoli skladby (nejsou v katalogu). */
export const WARMUPS: Record<string, Song> = {
  'warmup-scale': {
    slug: 'warmup-scale',
    title: 'Rozcvička 1: střídání L a P ruky',
    artist: 'Učebnice – základy',
    category: 'hry',
    difficulty: 1,
    key: 'C dur',
    bpm: 84,
    youtubeId: '',
    youtubeSearch: '15 note steel tongue drum scale exercise',
    chapters: [],
    tip: 'Střídej levou (L) a pravou (P) paličku cik-cak směrem nahoru po bubnu a plynule zpět dolů.',
    notes: seq('1:1, 2:1, 3:1, 4:1, 5:1, 6:1, 7:1, 1°:2, 7:1, 6:1, 5:1, 4:1, 3:1, 2:1, 1:2')
  },
  'warmup-bass': {
    slug: 'warmup-bass',
    title: 'Rozcvička 2: střed 3. a pravá ruka',
    artist: 'Učebnice – základy',
    category: 'hry',
    difficulty: 1,
    key: 'C dur',
    bpm: 88,
    youtubeId: '',
    youtubeSearch: '15 note tongue drum beginner rhythm',
    chapters: [],
    tip: 'Levá palička hraje velký středový jazyk 3. (E3) a pravá palička přesně trefuje horní tóny.',
    notes: seq('3.:1, 3:1, 3.:1, 5:1, 3.:1, 1°:1, 3.:1, 3°:2')
  },
  'warmup-chord': {
    slug: 'warmup-chord',
    title: 'Rozcvička 3: filmový rozklad akordu',
    artist: 'Učebnice – základy',
    category: 'filmy',
    difficulty: 1,
    key: 'A moll',
    bpm: 80,
    youtubeId: '',
    youtubeSearch: 'steel tongue drum arpeggio tutorial',
    chapters: [],
    tip: 'Nech všechny tóny znít dohromady jako při hře na harfu – vytvoříš bohatý filmový akord.',
    notes: seq('6.:1, 3:1, 6:1, 7:1, 1°:1, 3°:2, 1°:1, 6:1, 3:1, 6.:2')
  }
};
