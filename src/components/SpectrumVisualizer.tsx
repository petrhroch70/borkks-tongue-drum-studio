import { useEffect, useRef } from 'react';
import { getDrumRuntime } from '../core/runtime/DrumStudioRuntime';

interface SpectrumVisualizerProps {
  color: string;
  barCount?: number;
}

export function SpectrumVisualizer({ color, barCount = 12 }: SpectrumVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const runtime = getDrumRuntime();
    const bins = new Uint8Array(new ArrayBuffer(128));
    let rafId = 0;

    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const ok = runtime.readSpectrum(bins);
      const gap = 2;
      const barW = Math.max(2, Math.floor((w - gap * (barCount - 1)) / barCount));

      for (let i = 0; i < barCount; i += 1) {
        const binIdx = Math.min(bins.length - 1, 2 + i * 3);
        const val = ok ? (bins[binIdx] ?? 0) / 255 : 0;
        const barH = Math.max(2, Math.round(val * (h - 2)));
        const x = i * (barW + gap);
        const y = h - barH;
        ctx.fillStyle = val > 0.04 ? color : 'rgba(113,113,122,0.35)';
        ctx.fillRect(x, y, barW, barH);
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [color, barCount]);

  return (
    <canvas
      ref={canvasRef}
      width={barCount * 5}
      height={20}
      aria-hidden="true"
      className="hidden h-5 w-14 rounded-md border border-zinc-800 bg-zinc-900/80 px-1 py-0.5 md:block"
    />
  );
}
