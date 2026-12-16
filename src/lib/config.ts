/**
 * Jediné místo pro osobní nastavení dárkové aplikace.
 * Jméno je ve vokativu (oslovení), např. „Berte“.
 */
export const RECIPIENT_NAME = 'Berte';

/** Věk oslavence (pro text banneru). */
export const BIRTHDAY_AGE = 13;

export const BIRTHDAY_TEXT = `Všechno nejlepší k ${BIRTHDAY_AGE}. narozeninám, ${RECIPIENT_NAME}!`;

export const SKIN_IDS = ['gaming', 'minecraft', 'ozzy', 'astral'] as const;
export type SkinId = (typeof SKIN_IDS)[number];

export const SKIN_BANNERS: Record<SkinId, string> = {
  gaming: `🎮 GAMING ARENA • ${BIRTHDAY_TEXT}`,
  minecraft: `⛏️ MINECRAFT CRAFT • ${BIRTHDAY_TEXT}`,
  ozzy: `🦇 NÁVŠTĚVA U OZZYHO • ${BIRTHDAY_TEXT}`,
  astral: `✨ ASTRAL STEEL • ${BIRTHDAY_TEXT}`
};
