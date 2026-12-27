import type { ReactNode } from 'react';
import { useStudioStore } from '../store/useStudioStore';

interface HelpTooltipProps {
  text: string;
  children: ReactNode;
  position?: 'top' | 'bottom';
  align?: 'center' | 'left' | 'right';
}

export function HelpTooltip({
  text,
  children,
  position = 'bottom',
  align = 'center',
}: HelpTooltipProps) {
  const showTooltips = useStudioStore((s) => s.snapshot.settings.showTooltips);
  if (!showTooltips) {
    return <>{children}</>;
  }

  const posClass = position === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';
  const alignClass =
    align === 'right'
      ? 'right-0'
      : align === 'left'
        ? 'left-0'
        : 'left-1/2 -translate-x-1/2';

  return (
    <span className="group/tip relative inline-flex items-center">
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none absolute ${posClass} ${alignClass} z-[120] w-max max-w-[260px] rounded-lg border border-zinc-700/90 bg-zinc-950/95 px-2.5 py-1.5 text-[11px] font-medium leading-snug text-zinc-200 opacity-0 shadow-2xl transition-opacity delay-150 duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100`}
      >
        {text}
      </span>
    </span>
  );
}
