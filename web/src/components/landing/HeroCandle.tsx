"use client";

import { useEffect, useRef } from "react";
import { onPointer } from "@/components/motion/pointer";

/**
 * The hero's candle, built to burn down. Everything that moves reads one CSS variable,
 * --burn (0 to 1), set by the hero's scroll loop, so burning costs no React renders:
 *  - the wax body shortens from the top (scaleY from its base)
 *  - the cap, drips, wick and flame ride down with the top edge
 *  - the pool of melted wax in the dish widens
 * --ignite (0 to 1) brings the flame up when the match is struck.
 *
 * Geometry (viewBox 80 x 260): wax from y 64 to 232, dish at 236. The top travels BURN_TRAVEL
 * units at full burn. Hero.tsx reads FLAME_Y and BURN_TRAVEL to aim the light at the flame.
 */
export const CANDLE_VIEWBOX = { w: 80, h: 260 };
export const FLAME_Y = 40;
export const BURN_TRAVEL = 104;

export function HeroCandle({ className = "" }: { className?: string }) {
  const top = `translateY(calc(var(--burn, 0) * ${BURN_TRAVEL}px))`;
  const leanRef = useRef<SVGGElement>(null);

  // the flame leans away from fast pointer movement, as if from the draught it makes
  useEffect(() => {
    const g = leanRef.current;
    if (!g || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    return onPointer((s) => {
      const lean = Math.max(-16, Math.min(16, -s.vx * 0.9));
      g.style.transform = `skewX(${lean.toFixed(2)}deg)`;
    });
  }, []);
  return (
    <svg viewBox={`0 0 ${CANDLE_VIEWBOX.w} ${CANDLE_VIEWBOX.h}`} className={className} aria-hidden="true" overflow="visible">
      <defs>
        <linearGradient id="hc-wax" x1="0" x2="1">
          <stop offset="0%" stopColor="#B9BDAA" />
          <stop offset="38%" stopColor="#F4EFE2" />
          <stop offset="62%" stopColor="#E7E0CD" />
          <stop offset="100%" stopColor="#9EA391" />
        </linearGradient>
        {/* light falling on the wax from the flame above */}
        <linearGradient id="hc-warm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFD08A" stopOpacity="0.55" />
          <stop offset="35%" stopColor="#FFD08A" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#FFD08A" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="hc-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFC56B" stopOpacity="0.6" />
          <stop offset="45%" stopColor="#E8A33D" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#E8A33D" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hc-flame" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor="#FFF6E4" />
          <stop offset="30%" stopColor="#FFD27E" />
          <stop offset="75%" stopColor="#EE9A2E" />
          <stop offset="100%" stopColor="#E8A33D" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="hc-brass" x1="0" x2="1">
          <stop offset="0%" stopColor="#3A3424" />
          <stop offset="45%" stopColor="#8C7A4E" />
          <stop offset="100%" stopColor="#2A261B" />
        </linearGradient>
      </defs>

      {/* dish */}
      <ellipse cx="40" cy="240" rx="36" ry="7" fill="url(#hc-brass)" />
      <ellipse cx="40" cy="237" rx="30" ry="5" fill="#1A1A14" />
      {/* melted wax pooling in the dish, widening as it burns */}
      <ellipse
        cx="40"
        cy="236"
        rx="20"
        ry="3.4"
        fill="#E7E0CD"
        style={{ transformBox: "fill-box", transformOrigin: "center", transform: "scaleX(calc(1 + var(--burn, 0) * 0.45))" }}
      />

      {/* wax body: shortens from the top, keeps its base */}
      <g style={{ transformBox: "fill-box", transformOrigin: "50% 100%", transform: `scaleY(calc(1 - var(--burn, 0) * ${(BURN_TRAVEL / 168).toFixed(4)}))` }}>
        <rect x="21" y="64" width="38" height="168" fill="url(#hc-wax)" />
        <rect
          x="21"
          y="64"
          width="38"
          height="168"
          fill="url(#hc-warm)"
          style={{ opacity: "var(--ignite, 0)" }}
        />
      </g>

      {/* the top edge and everything on it ride down together */}
      <g style={{ transform: top }}>
        <ellipse cx="40" cy="64" rx="19" ry="4.5" fill="#D9D2BF" />
        <ellipse cx="40" cy="64.5" rx="13" ry="2.6" fill="#F7F2E6" opacity="0.9" />
        {/* drips over the rim */}
        <path d="M25 63c0 7 1.5 11 1.5 16 0 2.6-2.8 2.6-2.8 0 0-4 .5-9 .3-16z" fill="#F4EFE2" />
        <path d="M52 64c0 10-1.6 14-1.6 21 0 3.2 3.2 3.2 3.2 0 0-6 .9-11 .9-21z" fill="#ECE5D3" />
        <path d="M33 66c0 5 .8 8 .8 12 0 2-2 2-2 0 0-3 .3-7 .1-12z" fill="#F1EBDC" opacity="0.9" />
        <path d="M45 66c0 14-1 20-1 30 0 3.6 3 3.6 3 0 0-9 .6-16 .6-30z" fill="#E9E2CF" opacity="0.85" />
        {/* wick */}
        <path d="M40 64c0-5 1.4-7 .2-11" stroke="#1B1A15" strokeWidth="2" fill="none" strokeLinecap="round" />
        <circle cx="40.2" cy="53" r="1.3" fill="#E8A33D" style={{ opacity: "var(--ignite, 0)" }} />

        {/* the flame and its halo, brought up by --ignite */}
        <g
          className="hero-flame"
          style={{ transformBox: "view-box", transformOrigin: "40px 52px", opacity: "var(--ignite, 0)", transform: "scale(calc(0.3 + var(--ignite, 0) * 0.7))" }}
        >
          <circle cx="40" cy={FLAME_Y} r="38" fill="url(#hc-halo)" />
          <g ref={leanRef} style={{ transformBox: "view-box", transformOrigin: "40px 52px", transition: "transform 260ms ease-out" }}>
          <g className="animate-flicker" style={{ transformBox: "view-box", transformOrigin: "40px 52px" }}>
            <path d="M40 12c7 12 12 19 12 27a12 12 0 0 1-24 0c0-8 5-15 12-27z" fill="url(#hc-flame)" />
            <path d="M40 30c3.4 5.4 5.6 8.8 5.6 12.2a5.6 5.6 0 0 1-11.2 0c0-3.4 2.2-6.8 5.6-12.2z" fill="#FFFBF0" opacity="0.95" />
            {/* the cold blue root where the flame meets the wick */}
            <ellipse cx="40" cy="49" rx="3.4" ry="2.2" fill="#7FA7D9" opacity="0.45" />
          </g>
          </g>
        </g>
      </g>
    </svg>
  );
}
