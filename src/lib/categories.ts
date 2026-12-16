export type SongCategory = 'hry' | 'filmy' | 'rock';

export const CATEGORY_LABELS: Record<SongCategory, { name: string; badge: string }> = {
  hry: { name: 'Hry', badge: '🎮 Hry' },
  filmy: { name: 'Filmy a seriály', badge: '🎬 Filmy a seriály' },
  rock: { name: 'Rock a metal', badge: '🎸 Rock a metal' }
};
