import { CheckCircle2, Mic, MicOff, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SHAMANN_15_TONGUES, type NoteToken } from '../lib/drumConfig';
import { useStudioStore } from '../store/useStudioStore';

/**
 * Vizuální ručičková ladička pro všech 15 jazýčků reálného Shamann 14″ (inspirace Dinglo).
 * Měří přesnou odchylku v centech (−50c … 0 … +50c) a odškrtává čistě naladěné jazýčky.
 */
export function DrumTunerPanel() {
  const { t } = useTranslation();
  const snap = useStudioStore((s) => s.snapshot);
  const toggleMic = useStudioStore((s) => s.toggleMic);
  const [checkedTokens, setCheckedTokens] = useState<NoteToken[]>([]);

  const heard = snap.micHeard;
  const micActive = snap.micStatus === 'active';

  useEffect(() => {
    if (!heard) return;
    if (Math.abs(heard.cents) <= 15) {
      setCheckedTokens((prev) => (prev.includes(heard.token) ? prev : [...prev, heard.token]));
    }
  }, [heard]);

  const clampedCents = heard ? Math.max(-50, Math.min(50, heard.cents)) : 0;
  // Angle -70deg..+70deg
  const needleAngle = (clampedCents / 50) * 68;
  const inTune = heard !== null && Math.abs(heard.cents) <= 12;

  return (
    <div className="bbs-panel space-y-3 rounded-2xl p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-black uppercase tracking-wider text-zinc-100">
            {t('v3.tuner.title')} ({checkedTokens.length}/15)
          </h3>
          <p className="text-[11px] text-zinc-400">{t('v3.tuner.subtitle')}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {checkedTokens.length > 0 && (
            <button
              type="button"
              onClick={() => setCheckedTokens([])}
              title={t('v3.tuner.reset')}
              className="rounded-lg border border-zinc-700 bg-zinc-950 p-1.5 text-zinc-400 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => void toggleMic()}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
              micActive
                ? 'bg-rose-500 text-white hover:bg-rose-400'
                : 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
            }`}
          >
            {micActive ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            <span>{micActive ? t('settings.mic.toggleOff') : t('settings.mic.toggleOn')}</span>
          </button>
        </div>
      </div>

      {/* Arc Needle Gauge */}
      <div className="flex flex-col items-center rounded-xl border border-zinc-800 bg-zinc-950/90 p-3">
        <svg viewBox="0 0 240 128" className="h-28 w-56">
          {/* Background Arc */}
          <path
            d="M 24 110 A 96 96 0 0 1 216 110"
            fill="none"
            stroke="#27272a"
            strokeWidth="10"
            strokeLinecap="round"
          />
          {/* Green Center Sweet-Spot Arc */}
          <path
            d="M 102 16 A 96 96 0 0 1 138 16"
            fill="none"
            stroke="#10b981"
            strokeWidth="10"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Scale ticks */}
          <text x="20" y="124" className="fill-zinc-500 font-mono text-[9px]">−50c</text>
          <text x="120" y="12" textAnchor="middle" className="fill-emerald-400 font-mono text-[9px] font-bold">0</text>
          <text x="220" y="124" textAnchor="end" className="fill-zinc-500 font-mono text-[9px]">+50c</text>

          {/* Moving Needle */}
          <g transform={`translate(120, 110) rotate(${heard ? needleAngle : 0})`}>
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="-86"
              stroke={!heard ? '#52525b' : inTune ? '#34d399' : '#fbbf24'}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <circle r="6" fill={!heard ? '#52525b' : inTune ? '#34d399' : '#fbbf24'} />
          </g>
        </svg>

        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-mono text-2xl font-black text-white">
            {heard ? heard.token : '—'}
          </span>
          <span className="font-mono text-sm font-bold text-zinc-400">
            {heard ? `${heard.czNote} • ${Math.round(heard.freq)} Hz` : t('v3.tuner.strikeHint')}
          </span>
        </div>
        {heard && (
          <span
            className={`mt-1 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold ${
              inTune
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {inTune
              ? t('play.micInTune')
              : `${heard.cents > 0 ? '+' : ''}${Math.round(heard.cents)} c`}
          </span>
        )}
      </div>

      {/* 15-Tongue Health Checklist */}
      <div className="grid grid-cols-5 gap-1.5">
        {SHAMANN_15_TONGUES.map((tg) => {
          const ok = checkedTokens.includes(tg.token);
          const cur = heard?.token === tg.token;
          return (
            <div
              key={tg.token}
              className={`flex items-center justify-center gap-1 rounded-lg border py-1 font-mono text-[11px] font-bold ${
                cur
                  ? 'border-cyan-400 bg-cyan-500/20 text-white'
                  : ok
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400'
              }`}
            >
              <span>{tg.token}</span>
              {ok && <CheckCircle2 className="h-3 w-3 text-emerald-400" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
