import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  handFor,
  SHAMANN_15_TONGUES,
  type Hand,
  type NoteToken,
  type TongueSpec,
} from '../lib/drumConfig';
import {
  TOKEN_TO_KEY_LABEL,
  type DrumOrnamentId,
  type LabelMode,
} from '../core/config/appSettings';

export interface ActiveApproachRing {
  token: NoteToken;
  /** 0 = daleko, 1 = přesně okamžik úderu */
  progress: number;
}

interface TongueDrumCanvasProps {
  accentHex: string;
  mirrored: boolean;
  labelMode: LabelMode;
  ornament: DrumOrnamentId;
  /** Aktuálně cílový jazýček ve výuce (pulzuje). */
  targetToken?: NoteToken | null;
  /** Více cílových jazýčků najednou (souzvuk oběma paličkami v Kapitole 4). */
  targetTokens?: readonly NoteToken[];
  /** Další nadcházející jazýček ve výuce (příprava druhé ruky). */
  nextToken?: NoteToken | null;
  /** Více nadcházejících jazýčků najednou. */
  nextTokens?: readonly NoteToken[];
  /** Zobrazí nepřehlédnutelnou zlatou pulzující šipku / bublinu s číslem a rukou nad cílovým jazýčkem. */
  showPointerBubble?: boolean;
  /** Jazýček právě rozpoznaný mikrofonem z reálného bubnu. */
  heardToken?: NoteToken | null;
  /** Zmenšující se neonový prstenec pro Arkádu (0..1). */
  approachRings?: readonly ActiveApproachRing[];
  /** Poslední zahraný tón (ze store nebo z lokálního přehrávače) pro vizuální ripple. */
  flashToken?: NoteToken | null;
  /** Více zahraných tónů najednou (pro souzvuky). */
  flashTokens?: readonly NoteToken[];
  flashSeq?: number;
  /** Kompaktnější zobrazení (např. vedle editoru). */
  compact?: boolean;
  /** Volitelný perkusivní „Shell Slap“ při klepnutí na vnější ocelový okraj bubnu. */
  onShellSlap?: (velocity: number) => void;
  /** Aktivní kombo (při >= 8 spustí výraznější částicovou rezonanci). */
  comboCount?: number;
  onStrike?: (token: NoteToken, velocity: number) => void;
}

interface Ripple {
  id: number;
  cx: number;
  cy: number;
  color: string;
}

interface SparkParticle {
  id: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
}

function handColor(hand: Hand): string {
  if (hand === 'L') return '#22d3ee'; // azurová (levá palička)
  if (hand === 'P') return '#f43f5e'; // karmínová/růžová (pravá palička)
  return '#fbbf24'; // zlatá (střed 3. E3)
}

export function TongueDrumCanvas({
  accentHex,
  mirrored,
  labelMode,
  ornament,
  targetToken = null,
  targetTokens,
  nextToken = null,
  nextTokens,
  showPointerBubble = false,
  heardToken = null,
  approachRings = [],
  flashToken = null,
  flashTokens,
  flashSeq = 0,
  compact = false,
  onShellSlap,
  comboCount = 0,
  onStrike,
}: TongueDrumCanvasProps) {
  const { t } = useTranslation();
  const uid = useId().replace(/:/g, '');
  const [litMap, setLitMap] = useState<Partial<Record<NoteToken, number>>>({});
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [particles, setParticles] = useState<SparkParticle[]>([]);
  const [rimFlash, setRimFlash] = useState(false);
  const rippleIdRef = useRef(0);

  const outerTongues = useMemo(() => {
    return SHAMANN_15_TONGUES.filter((x) => !x.isCenter).map((spec) => {
      const effAngle = mirrored ? -spec.angleDeg : spec.angleDeg;
      const rad = ((effAngle - 90) * Math.PI) / 180;
      const r = 152;
      const cx = 250 + r * Math.cos(rad);
      const cy = 250 + r * Math.sin(rad);
      const w = Math.round(44 * spec.scale);
      const h = Math.round(90 * spec.scale);
      const hand = handFor(spec.token, mirrored);
      return { ...spec, effAngle, cx, cy, w, h, hand };
    });
  }, [mirrored]);

  const centerTongue = useMemo(() => {
    const c = SHAMANN_15_TONGUES.find((x) => x.isCenter)!;
    return { ...c, cx: 250, cy: 250, hand: 'Střed' as Hand };
  }, []);

  const coordsByToken = useMemo(() => {
    const map = new Map<NoteToken, { cx: number; cy: number; hand: Hand }>();
    map.set(centerTongue.token, { cx: 250, cy: 250, hand: 'Střed' });
    for (const o of outerTongues) {
      map.set(o.token, { cx: o.cx, cy: o.cy, hand: o.hand });
    }
    return map;
  }, [outerTongues, centerTongue]);

  const triggerVisualHit = (token: NoteToken) => {
    const info = coordsByToken.get(token);
    if (!info) return;
    const stamp = Date.now();
    setLitMap((prev) => ({ ...prev, [token]: stamp }));
    window.setTimeout(() => {
      setLitMap((prev) => {
        if (prev[token] !== stamp) return prev;
        const copy = { ...prev };
        delete copy[token];
        return copy;
      });
    }, 280);

    const rid = ++rippleIdRef.current;
    const color = handColor(info.hand);
    setRipples((prev) => [...prev.slice(-8), { id: rid, cx: info.cx, cy: info.cy, color }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== rid));
    }, 560);

    // Particle resonance sparks (more vivid at high combos)
    const count = comboCount >= 8 ? 8 : 5;
    const batch: SparkParticle[] = Array.from({ length: count }, (_, i) => {
      const ang = (i / count) * Math.PI * 2 + (rid % 7) * 0.4;
      const dist = comboCount >= 8 ? 46 : 32;
      return {
        id: rid * 100 + i,
        x: info.cx,
        y: info.cy,
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        color: comboCount >= 8 ? '#fbbf24' : color,
      };
    });
    setParticles((prev) => [...prev.slice(-24), ...batch]);
    window.setTimeout(() => {
      const ids = new Set(batch.map((b) => b.id));
      setParticles((prev) => prev.filter((p) => !ids.has(p.id)));
    }, 460);
  };

  const handleShellSlapClick = (e: React.PointerEvent<SVGCircleElement>) => {
    if (!onShellSlap) return;
    e.preventDefault();
    setRimFlash(true);
    window.setTimeout(() => setRimFlash(false), 180);
    onShellSlap(0.85);
  };

  useEffect(() => {
    if (flashSeq === 0) return;
    if (flashTokens && flashTokens.length > 0) {
      flashTokens.forEach((ft) => triggerVisualHit(ft));
      return;
    }
    if (flashToken) triggerVisualHit(flashToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flashToken, flashTokens, flashSeq]);

  const activeTargetSet = useMemo(() => {
    const s = new Set<NoteToken>();
    if (targetTokens && targetTokens.length > 0) {
      for (const tok of targetTokens) s.add(tok);
    } else if (targetToken) {
      s.add(targetToken);
    }
    return s;
  }, [targetToken, targetTokens]);

  const activeNextSet = useMemo(() => {
    const s = new Set<NoteToken>();
    if (nextTokens && nextTokens.length > 0) {
      for (const tok of nextTokens) s.add(tok);
    } else if (nextToken) {
      s.add(nextToken);
    }
    return s;
  }, [nextToken, nextTokens]);

  const handlePointerHit = (
    e: React.PointerEvent<SVGGElement>,
    token: NoteToken,
    isCenter: boolean
  ) => {
    e.preventDefault();
    // Lehká dynamika podle vzdálenosti od středu jazýčku
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width / 2);
    const dy = (e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2);
    const dist = Math.min(1, Math.hypot(dx, dy));
    const velocity = isCenter ? 0.94 - dist * 0.22 : 0.92 - dist * 0.24;
    triggerVisualHit(token);
    onStrike?.(token, Math.max(0.45, Math.min(1, velocity)));
  };

  const formatLabels = (spec: TongueSpec): { main: string; sub: string } => {
    switch (labelMode) {
      case 'notes':
        return { main: spec.czNote, sub: '' };
      case 'both':
        return { main: spec.token, sub: spec.czNote };
      case 'keys':
        return { main: TOKEN_TO_KEY_LABEL[spec.token], sub: spec.token };
      case 'numbers':
      default:
        return { main: spec.token, sub: '' };
    }
  };

  const approachByToken = useMemo(() => {
    const m = new Map<NoteToken, number>();
    for (const r of approachRings) {
      const prev = m.get(r.token);
      if (prev === undefined || r.progress > prev) {
        m.set(r.token, r.progress);
      }
    }
    return m;
  }, [approachRings]);

  return (
    <div className={`mx-auto w-full select-none ${compact ? 'max-w-[380px]' : 'max-w-[490px]'}`}>
      <svg
        viewBox="0 0 500 500"
        className="block h-auto w-full touch-none drop-shadow-[0_24px_45px_rgba(0,0,0,0.8)]"
        role="group"
        aria-label={t('drum.ariaLabel')}
      >
        <defs>
          <radialGradient id={`body-${uid}`} cx="36%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#353d4f" />
            <stop offset="48%" stopColor="#1c212e" />
            <stop offset="88%" stopColor="#0f121a" />
            <stop offset="100%" stopColor="#090b10" />
          </radialGradient>
          <radialGradient id={`rim-${uid}`} cx="50%" cy="20%" r="80%">
            <stop offset="0%" stopColor="#475569" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#090b10" stopOpacity="0.95" />
          </radialGradient>
          <radialGradient id={`sheen-${uid}`} cx="30%" cy="22%" r="55%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.03" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.28" />
          </radialGradient>
          <linearGradient id={`tongue-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2c3446" />
            <stop offset="55%" stopColor="#1d2331" />
            <stop offset="100%" stopColor="#141824" />
          </linearGradient>
          <filter id={`glow-${uid}`} x="-35%" y="-35%" width="170%" height="170%">
            <feGaussianBlur stdDeviation="5.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Outer Steel Rim (Clickable for percussive Shell Slap!) */}
        <circle
          cx="250"
          cy="250"
          r="244"
          fill={`url(#rim-${uid})`}
          stroke={rimFlash ? '#f4f4f5' : '#27272a'}
          strokeWidth={rimFlash ? 5 : 3}
          onPointerDown={handleShellSlapClick}
          className={onShellSlap ? 'cursor-pointer' : undefined}
        />
        {/* Main Shamann 14" Steel Shell */}
        <circle
          cx="250"
          cy="250"
          r="233"
          fill={`url(#body-${uid})`}
          stroke={rimFlash ? '#ffffff' : accentHex}
          strokeOpacity={rimFlash ? 0.95 : 0.55}
          strokeWidth={rimFlash ? 3.5 : 2.4}
          onPointerDown={handleShellSlapClick}
          className={onShellSlap ? 'cursor-pointer' : undefined}
        />
        <circle cx="250" cy="250" r="233" fill={`url(#sheen-${uid})`} pointerEvents="none" />

        {/* Subtle Ornament Rings */}
        <g pointerEvents="none">
          {ornament === 'cyber' && (
            <>
              <circle
                cx="250"
                cy="250"
                r="220"
                fill="none"
                stroke={accentHex}
                strokeWidth="1.5"
                strokeDasharray="14 6"
                opacity="0.38"
              />
              <circle
                cx="250"
                cy="250"
                r="82"
                fill="none"
                stroke={accentHex}
                strokeWidth="1"
                strokeDasharray="3 5"
                opacity="0.28"
              />
            </>
          )}
          {ornament === 'voxel' && (
            <>
              <circle
                cx="250"
                cy="250"
                r="219"
                fill="none"
                stroke="#4aedf9"
                strokeWidth="2"
                strokeDasharray="10 6"
                opacity="0.45"
              />
              <rect
                x="198"
                y="198"
                width="104"
                height="104"
                fill="none"
                stroke="#84cc16"
                strokeWidth="1.5"
                opacity="0.35"
                transform="rotate(45 250 250)"
              />
            </>
          )}
          {ornament === 'rock' && (
            <>
              <circle
                cx="250"
                cy="250"
                r="220"
                fill="none"
                stroke="#f43f5e"
                strokeWidth="2"
                strokeDasharray="3 9"
                opacity="0.62"
              />
              <polygon
                points="250,145 282,330 156,216 344,216 218,330"
                fill="none"
                stroke="#a855f7"
                strokeWidth="1.4"
                opacity="0.32"
              />
            </>
          )}
          {ornament === 'astral' && (
            <>
              <circle
                cx="250"
                cy="250"
                r="219"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.4"
                strokeDasharray="2 6"
                opacity="0.58"
              />
              <circle
                cx="250"
                cy="250"
                r="92"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.1"
                opacity="0.32"
              />
            </>
          )}
        </g>

        {/* 14 Outer Tongues */}
        <g>
          {outerTongues.map((tItem) => {
            const isLit = Boolean(litMap[tItem.token]);
            const isTarget = activeTargetSet.has(tItem.token);
            const isNext = activeNextSet.has(tItem.token) && !isTarget;
            const isHeard = heardToken === tItem.token;
            const approach = approachByToken.get(tItem.token);
            const hCol = handColor(tItem.hand);
            const labels = formatLabels(tItem);

            return (
              <g
                key={tItem.token}
                transform={`translate(${tItem.cx.toFixed(1)}, ${tItem.cy.toFixed(1)})`}
                onPointerDown={(e) => handlePointerHit(e, tItem.token, false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    triggerVisualHit(tItem.token);
                    onStrike?.(tItem.token, 0.88);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`${tItem.token} (${tItem.czNote})`}
                className="cursor-pointer outline-none"
              >
                <g transform={`rotate(${tItem.effAngle})`}>
                  {/* Generous invisible hit area for mobile/tablet touch */}
                  <rect
                    x={-Math.max(tItem.w, 56) / 2}
                    y={-tItem.h / 2}
                    width={Math.max(tItem.w, 56)}
                    height={tItem.h}
                    fill="transparent"
                  />
                  {/* U-cut Steel Slot Glow */}
                  <rect
                    x={-tItem.w / 2}
                    y={-tItem.h / 2}
                    width={tItem.w}
                    height={tItem.h}
                    rx={tItem.w / 2}
                    fill={isLit ? hCol : isTarget ? `${hCol}38` : `url(#tongue-${uid})`}
                    fillOpacity={isLit ? 0.85 : 1}
                    stroke={
                      isLit || isTarget
                        ? hCol
                        : isHeard
                          ? '#34d399'
                          : isNext
                            ? hCol
                            : 'rgba(148,163,184,0.34)'
                    }
                    strokeWidth={isLit || isTarget ? 3.2 : isHeard ? 2.6 : isNext ? 2 : 1.5}
                    strokeDasharray={isNext ? '5 4' : undefined}
                    filter={isLit || isTarget ? `url(#glow-${uid})` : undefined}
                    style={{ transition: 'fill 90ms ease, stroke 90ms ease' }}
                  />
                  {/* Tuning notch hole (characteristic of laser-cut steel tongue drums) */}
                  <circle
                    cx="0"
                    cy={-tItem.h / 2 + 12}
                    r="3.1"
                    fill="#05070b"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="0.8"
                  />
                </g>

                {/* Arcade Approach Ring shrinking onto tongue */}
                {approach !== undefined && (
                  <circle
                    r={Math.max(20, 62 - approach * 38)}
                    fill="none"
                    stroke={hCol}
                    strokeWidth={2.5 + approach * 1.5}
                    opacity={0.35 + approach * 0.65}
                    pointerEvents="none"
                  />
                )}

                {/* Microphone Heard Halo */}
                {isHeard && (
                  <circle
                    r="32"
                    fill="none"
                    stroke="#34d399"
                    strokeWidth="2.2"
                    opacity="0.85"
                    pointerEvents="none"
                  />
                )}

                <text
                  y={labels.sub ? -1 : 5}
                  textAnchor="middle"
                  pointerEvents="none"
                  className="font-mono font-black"
                  fontSize={labels.main.length > 2 ? 13 : 16}
                  fill={isLit ? '#09090b' : isTarget ? '#ffffff' : '#e4e4e7'}
                >
                  {labels.main}
                </text>
                {labels.sub && (
                  <text
                    y={15}
                    textAnchor="middle"
                    pointerEvents="none"
                    className="font-mono font-bold"
                    fontSize="10"
                    fill={isLit ? '#18181b' : '#a1a1aa'}
                  >
                    {labels.sub}
                  </text>
                )}
              </g>
            );
          })}
        </g>

        {/* Center Bass Tongue: 3. (E3) */}
        {(() => {
          const isLit = Boolean(litMap[centerTongue.token]);
          const isTarget = activeTargetSet.has(centerTongue.token);
          const isNext = activeNextSet.has(centerTongue.token) && !isTarget;
          const isHeard = heardToken === centerTongue.token;
          const approach = approachByToken.get(centerTongue.token);
          const hCol = handColor('Střed');
          const labels = formatLabels(centerTongue);

          return (
            <g
              transform="translate(250, 250)"
              onPointerDown={(e) => handlePointerHit(e, centerTongue.token, true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  triggerVisualHit(centerTongue.token);
                  onStrike?.(centerTongue.token, 0.92);
                }
              }}
              role="button"
              tabIndex={0}
              aria-label={`Střed ${centerTongue.token} (${centerTongue.czNote})`}
              className="cursor-pointer outline-none"
            >
              <circle
                r="56"
                fill={isLit ? hCol : isTarget ? `${hCol}38` : `url(#tongue-${uid})`}
                fillOpacity={isLit ? 0.88 : 1}
                stroke={
                  isLit || isTarget
                    ? hCol
                    : isHeard
                      ? '#34d399'
                      : isNext
                        ? hCol
                        : 'rgba(251,191,36,0.45)'
                }
                strokeWidth={isLit || isTarget ? 3.6 : isNext ? 2.2 : 1.8}
                strokeDasharray={isNext ? '6 4' : undefined}
                filter={isLit || isTarget ? `url(#glow-${uid})` : undefined}
                style={{ transition: 'fill 90ms ease, stroke 90ms ease' }}
              />
              <circle
                r="45"
                fill="none"
                stroke={accentHex}
                strokeWidth="1.2"
                strokeDasharray="4 4"
                opacity="0.45"
                pointerEvents="none"
              />
              {approach !== undefined && (
                <circle
                  r={Math.max(52, 98 - approach * 44)}
                  fill="none"
                  stroke={hCol}
                  strokeWidth={3 + approach * 1.5}
                  opacity={0.35 + approach * 0.65}
                  pointerEvents="none"
                />
              )}
              {isHeard && (
                <circle
                  r="62"
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2.5"
                  opacity="0.85"
                  pointerEvents="none"
                />
              )}
              <text
                y={labels.sub ? 0 : 7}
                textAnchor="middle"
                pointerEvents="none"
                className="font-mono font-black"
                fontSize={labels.main.length > 3 ? 15 : 22}
                fill={isLit ? '#09090b' : '#fef3c7'}
              >
                {labels.main}
              </text>
              {labels.sub && (
                <text
                  y={20}
                  textAnchor="middle"
                  pointerEvents="none"
                  className="font-mono font-bold"
                  fontSize="11"
                  fill={isLit ? '#18181b' : '#fde68a'}
                >
                  {labels.sub}
                </text>
              )}
            </g>
          );
        })()}

        {/* Golden Pulsing Pointer Bubbles (Duolingo Wait Mode) */}
        {showPointerBubble && activeTargetSet.size > 0 && (
          <g pointerEvents="none">
            {Array.from(activeTargetSet).map((tok) => {
              const info = coordsByToken.get(tok);
              const spec = SHAMANN_15_TONGUES.find((x) => x.token === tok);
              if (!info || !spec) return null;
              const hLabel = info.hand === 'Střed' ? '●' : info.hand;
              const bx = Math.max(58, Math.min(442, info.cx));
              const by = Math.max(54, info.cy - (spec.isCenter ? 76 : 58));
              const bubbleText = `${tok} ${spec.czNote} · ${hLabel}`;
              return (
                <g key={tok} transform={`translate(${bx.toFixed(1)}, ${by.toFixed(1)})`}>
                  <g className="drum-pointer-bubble">
                    <rect
                      x="-46"
                      y="-24"
                      width="92"
                      height="24"
                      rx="12"
                      fill="#fbbf24"
                      stroke="#fef3c7"
                      strokeWidth="1.5"
                    />
                    <polygon points="-6,0 6,0 0,9" fill="#fbbf24" />
                    <text
                      y="-8"
                      textAnchor="middle"
                      className="font-mono font-black"
                      fontSize="11"
                      fill="#09090b"
                    >
                      {bubbleText}
                    </text>
                  </g>
                </g>
              );
            })}
          </g>
        )}

        {/* Hit Ripples & Particle Sparks */}
        <g pointerEvents="none">
          {ripples.map((r) => (
            <circle
              key={r.id}
              cx={r.cx}
              cy={r.cy}
              r="30"
              fill="none"
              stroke={r.color}
              strokeWidth="2.8"
              className="drum-ripple"
            />
          ))}
          {particles.map((p) => (
            <circle
              key={p.id}
              cx={p.x + p.dx}
              cy={p.y + p.dy}
              r="3.2"
              fill={p.color}
              className="drum-spark"
            />
          ))}
        </g>
      </svg>

      {/* Hand Color Legend */}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-[11px] font-semibold text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
          {t('drum.handLeft')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          {t('drum.handCenter')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          {t('drum.handRight')}
        </span>
      </div>
    </div>
  );
}
