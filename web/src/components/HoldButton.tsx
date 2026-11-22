"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface HoldButtonProps {
  onConfirm: () => void;
  children: ReactNode;
  disabled?: boolean;
  /** How long to hold, in ms */
  duration?: number;
  className?: string;
}

/**
 * For irreversible acts (attesting a death, revoking a pass): press and hold to
 * confirm. Works with pointer, Space and Enter. The fill shows progress.
 */
export function HoldButton({ onConfirm, children, disabled, duration = 1400, className }: HoldButtonProps) {
  const [progress, setProgress] = useState(0);
  const start = useRef<number | null>(null);
  const raf = useRef(0);
  const fired = useRef(false);

  const stop = () => {
    start.current = null;
    cancelAnimationFrame(raf.current);
    if (!fired.current) setProgress(0);
  };

  const begin = () => {
    if (disabled || start.current !== null) return;
    fired.current = false;
    start.current = performance.now();
    const tick = (t: number) => {
      if (start.current === null) return;
      const p = Math.min(1, (t - start.current) / duration);
      setProgress(p);
      if (p >= 1) {
        fired.current = true;
        start.current = null;
        onConfirm();
        window.setTimeout(() => setProgress(0), 600);
        return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={begin}
      onPointerUp={stop}
      onPointerLeave={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          begin();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") stop();
      }}
      className={cn(
        "relative isolate h-12 w-full overflow-hidden rounded-lg border border-amber/50 bg-ash-800 px-6 font-medium text-bone transition-colors duration-150 disabled:pointer-events-none disabled:opacity-45",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 -z-10 bg-amber"
        style={{ width: `${progress * 100}%` }}
      />
      <span className={cn("relative transition-colors", progress > 0.5 && "text-stone")}>{children}</span>
      <span className="sr-only"> (press and hold to confirm)</span>
    </button>
  );
}
