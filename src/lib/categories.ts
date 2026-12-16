export type SongCategory = 'hry' | 'filmy' | 'rock';

export const CATEGORY_LABELS: Record<SongCategory, { name: string; badge: string }> = {
  hry: { name: 'Hry', badge: '🎮 Hry' },
  filmy: { name: 'Filmy a\u00a0seriály', badge: '🎬 Filmy a\u00a0seriály' },
  rock: { name: 'Rock a\u00a0metal', badge: '🎸 Rock a\u00a0metal' }
};
