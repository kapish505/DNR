"use client";

import { useEffect, useId, useRef } from "react";
import { onPointer } from "@/components/motion/pointer";

/**
 * A carved pumpkin with a candle inside. The light in its eyes turns to follow the pointer,
 * and the glow flares as the pointer comes close (--near, 0 to 1). The flame flickers on its own.
 */
export function JackOLantern({ className = "", mood = "grin" }: { className?: string; mood?: "grin" | "gape" }) {
  const ref = useRef<SVGSVGElement>(null);
  const eyesRef = useRef<SVGGElement>(null);
  const id = useId().replace(/:/g, "");

  useEffect(() => {
    const el = ref.current;
    const eyes = eyesRef.current;
    if (!el || !eyes) return;
    return onPointer((s) => {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || !s.active) return;
      const dx = s.x - (r.left + r.width / 2);
      const dy = s.y - (r.top + r.height * 0.45);
      const d = Math.max(1, Math.hypot(dx, dy));
      eyes.setAttribute("transform", `translate(${((dx / d) * 2.6).toFixed(2)} ${((dy / d) * 1.8).toFixed(2)})`);
      el.style.setProperty("--near", (1 - Math.min(1, d / 360)).toFixed(3));
    });
  }, []);

  const mouth =
    mood === "grin"
      ? "M28 58c6 9 14 13 22 13s16-4 22-13l-5 1-3 5-4-4-4 5-6-4-6 4-4-5-4 4-3-5z"
      : "M36 56c3 10 8 15 14 15s11-5 14-15c-4 3-9 4-14 4s-10-1-14-4z";

  return (
    <svg ref={ref} viewBox="0 0 100 92" className={`jack ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id={`pk-${id}`} cx="42%" cy="38%" r="70%">
          <stop offset="0%" stopColor="#E88A35" />
          <stop offset="60%" stopColor="#B85A1C" />
          <stop offset="100%" stopColor="#6E3210" />
        </radialGradient>
        <radialGradient id={`halo-${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFB347" stopOpacity="0.55" />
          <stop offset="55%" stopColor="#FF9A2E" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#FF9A2E" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`glow-${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFF0B8" />
          <stop offset="45%" stopColor="#FFC24A" />
          <stop offset="100%" stopColor="#E87A1E" />
        </radialGradient>
      </defs>
      {/* its light: a halo in the air and a pool on the ground, both plain gradients (no filters) */}
      <circle className="jack-halo" cx="50" cy="50" r="62" fill={`url(#halo-${id})`} />
      <ellipse className="jack-spill" cx="50" cy="86" rx="50" ry="7" fill={`url(#halo-${id})`} />
      {/* stem */}
      <path d="M48 14c-1-6 1-10 6-12 1 2 0 3-2 4-1 2-1 5 0 8z" fill="#4A5A2C" />
      {/* ribs */}
      <ellipse cx="28" cy="50" rx="22" ry="32" fill={`url(#pk-${id})`} />
      <ellipse cx="72" cy="50" rx="22" ry="32" fill={`url(#pk-${id})`} />
      <ellipse cx="50" cy="50" rx="26" ry="35" fill={`url(#pk-${id})`} />
      <path d="M38 18c-6 10-7 54 0 66M62 18c6 10 7 54 0 66" stroke="#7A3812" strokeOpacity="0.55" fill="none" />
      {/* carved face, lit from inside */}
      <g className="jack-face" fill={`url(#glow-${id})`}>
        <path d="M28 40l10-11 9 13z" />
        <path d="M72 40l-10-11-9 13z" />
        <path d="M46 50l4-7 4 7z" />
        <path d={mouth} />
      </g>
      {/* the light in its eyes, which follows you */}
      <g ref={eyesRef}>
        <circle cx="37" cy="37" r="2.3" fill="#FFF8DC" />
        <circle cx="63" cy="37" r="2.3" fill="#FFF8DC" />
      </g>
    </svg>
  );
}
