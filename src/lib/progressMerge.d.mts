export interface ProgressSettings { skin: string; timbre: string; labelMode: string; mirrored: boolean; speed: number; loop: boolean; metronome: boolean }
export interface UserSongLike { slug: string }
export interface Progress<S extends UserSongLike = UserSongLike> { v: 1; mastered: string[]; userSongs: S[]; settings: ProgressSettings; settingsUpdatedAt: number }
export function mergeProgress<S extends UserSongLike>(base: Progress<S> | null, local: Progress<S>, server: Progress<S> | null): Progress<S>;
