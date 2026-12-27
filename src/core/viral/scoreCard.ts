import type { LearnSessionResult } from '../learn/LearnEngine';

export interface ScoreCardOptions {
  result: LearnSessionResult;
  playerName: string;
  rankLabel: string;
  accentHex: string;
}

/**
 * Vygeneruje a stáhne stylovou neonovou Score Card (PNG 1080×600) pro sdílení úspěchu.
 */
export function downloadScoreCardPng(opts: ScoreCardOptions): boolean {
  if (typeof document === 'undefined') return false;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  const { result, playerName, rankLabel, accentHex } = opts;

  // Dark studio background + glow
  ctx.fillStyle = '#07080c';
  ctx.fillRect(0, 0, 1080, 600);

  const glow = ctx.createRadialGradient(540, 120, 40, 540, 120, 520);
  glow.addColorStop(0, `${accentHex}38`);
  glow.addColorStop(1, 'rgba(7,8,12,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1080, 600);

  // Border card
  ctx.strokeStyle = `${accentHex}88`;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(36, 36, 1008, 528, 32);
  ctx.stroke();

  // Header brand
  ctx.fillStyle = accentHex;
  ctx.font = '900 22px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText("BORKK'S TONGUE DRUM STUDIO", 78, 96);

  ctx.fillStyle = '#a1a1aa';
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('SHAMANN 14″ • 15 TONES C MAJOR', 1002, 96);

  // Song Title
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(result.songTitle.slice(0, 34), 540, 195);

  // Stars
  ctx.font = '900 72px system-ui, sans-serif';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < result.stars ? '#fbbf24' : '#27272a';
    ctx.fillText('★', 440 + i * 100, 290);
  }

  // Metrics boxes
  const boxes = [
    { label: 'PŘESNOST', value: `${result.accuracyPercent}%`, color: '#34d399' },
    { label: 'MAX KOMBO', value: `×${result.maxCombo}`, color: '#fbbf24' },
    { label: 'SKÓRE', value: String(result.score), color: '#f4f4f5' },
    { label: 'XP', value: `+${result.xpEarned}`, color: accentHex },
  ];
  boxes.forEach((b, idx) => {
    const x = 90 + idx * 232;
    ctx.fillStyle = 'rgba(24,24,27,0.92)';
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, 340, 206, 118, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, x + 103, 376);

    ctx.fillStyle = b.color;
    ctx.font = '900 36px monospace';
    ctx.fillText(b.value, x + 103, 428);
  });

  // Footer
  ctx.fillStyle = '#d4d4d8';
  ctx.font = '700 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${playerName} · ${rankLabel}`, 78, 522);

  ctx.fillStyle = accentHex;
  ctx.textAlign = 'right';
  ctx.fillText('tonguedrum.berthroch.cz', 1002, 522);

  const url = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = url;
  a.download = `tongue-drum-${result.songSlug}-${result.accuracyPercent}pct.png`;
  a.click();
  return true;
}
