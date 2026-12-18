export const VALID_NOTES: Set<string>;
export const VALID_CATEGORIES: Set<string>;
export const NICE_DURATIONS: Set<number>;
export const VALID_STATUSES: Set<string>;
export const SLUG_RE: RegExp;
export const YOUTUBE_RE: RegExp;

export interface SongValidationResult {
  errors: string[];
  warnings: string[];
  toneCount: number;
}

export function validateSongData(data: unknown, options?: { expectedSlug?: string }): SongValidationResult;
