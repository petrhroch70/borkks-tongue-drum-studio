/**
 * Drobná české typografie (ČSN 01 6910) pro dynamicky vkládané texty:
 * pevná mezera za jednopísmennými předložkami/spojkami a před jednotkami.
 */
export function typo(input: string): string {
  let out = input;
  // Dvakrát kvůli sousedním jednopísmenným slovům („a v domě“). Bez lookbehind kvůli starším Safari.
  for (let i = 0; i < 2; i++) {
    out = out.replace(/(^|[\s(„“])([vkszouaiVKSZOUAI])[ \t]+/g, '$1$2 ');
  }
  return out.replace(/(\d)[ \t]+(Hz|BPM|%|tónů)/g, '$1 $2');
}

/** m:ss z celých sekund. */
export function formatTime(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}
