/**
 * Distribuční odkazy propojující webovou PWA na Cloudflare a Windows Desktop (.exe / .msi).
 */
export const WEB_APP_URL: string =
  (import.meta.env.VITE_WEB_APP_URL as string | undefined)?.trim() ||
  'https://tonguedrum.berthroch.cz';

export const WINDOWS_EXE_DOWNLOAD_URL: string =
  (import.meta.env.VITE_WINDOWS_DOWNLOAD_URL as string | undefined)?.trim() ||
  'https://github.com/petrhroch70/borkks-tongue-drum-studio/releases/latest';
