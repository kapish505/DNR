"use client";

import { useEffect, useRef, useState } from "react";
import { onPointer } from "@/components/motion/pointer";

/** A bat hanging upside down, wings folded, or (when `flying`) mid-flap. */
function Bat({ flying }: { flying: boolean }) {
  return flying ? (
    <svg viewBox="0 0 40 16" className="h-full w-full" aria-hidden="true">
      <path
        className="sky-bat-wings"
        d="M20 6c1-2 2-3 2-3l.5 2.4c3-.8 6 .6 8 3 2.2-1.6 5-2 7.5-1.5-1.8 1.3-2.8 3.4-3 5.6-2-1-4.4-1-6.4 0-.5-1.8-2.4-2.8-4.3-2.5-1.3.3-2 1.3-2.4 2.6h-3.8c-.4-1.3-1.1-2.3-2.4-2.6-1.9-.3-3.8.7-4.3 2.5-2-1-4.4-1-6.4 0-.2-2.2-1.2-4.3-3-5.6 2.5-.5 5.3-.1 7.5 1.5 2-2.4 5-3.8 8-3L18 3s1 1 2 3z"
        fill="#06090A"
        stroke="#C9D3C2"
        strokeOpacity="0.3"
        strokeWidth="0.6"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 16 30" className="h-full w-full" aria-hidden="true">
      <path d="M8 0v4" stroke="#06090A" strokeWidth="1" />
      <path d="M8 4c-4 1-6 6-6 12 0 5 2 9 6 12 4-3 6-7 6-12 0-6-2-11-6-12z" fill="#06090A" stroke="#C9D3C2" strokeOpacity="0.35" strokeWidth="0.7" />
      <path d="M5 26l3 4 3-4" fill="#06090A" />
      <circle className="bat-eye" cx="6.2" cy="23.6" r="1.1" fill="#FFB347" />
      <circle className="bat-eye" cx="9.8" cy="23.6" r="1.1" fill="#FFB347" />
    </svg>
  );
}

const SPOTS = [
  { x: 0, w: 14, h: 26, fx: -220, fy: -140, delay: 0 },
  { x: 22, w: 12, h: 22, fx: 160, fy: -200, delay: 60 },
  { x: 40, w: 15, h: 28, fx: 260, fy: -90, delay: 120 },
];

/**
 * Bats roosting upside down from a ledge. Bring the pointer close and they drop and scatter;
 * a few seconds later they come back to roost.
 */
export function BatRoost({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scattered, setScattered] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let back = 0;
    const off = onPointer((s) => {
      if (busy.current || !s.active) return;
      const r = el.getBoundingClientRect();
      const d = Math.hypot(s.x - (r.left + r.width / 2), s.y - (r.top + r.height / 2));
      if (d < 150) {
        busy.current = true;
        setScattered(true);
        back = window.setTimeout(() => {
          setScattered(false);
          window.setTimeout(() => (busy.current = false), 1600);
        }, 7000);
      }
    });
    return () => {
      off();
      window.clearTimeout(back);
    };
  }, []);

  return (
    <div aria-hidden="true" className={`pointer-events-none ${className}`}>
    <div ref={ref} className="relative h-8 w-16">
      {/* the branch they hang from */}
      <svg viewBox="0 0 120 20" className="absolute -left-8 -top-2 h-5 w-32 overflow-visible">
        <path d="M0 9c18-4 34 2 52-1s36-6 52-1 12 4 16 2" stroke="#2C3A30" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M30 7c3-5 8-7 12-8M84 6c4-3 6-7 6-10" stroke="#2C3A30" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
      {SPOTS.map((b, i) => (
        <div
          key={i}
          className={scattered ? "bat-flee" : "bat-hang"}
          style={{
            position: "absolute",
            left: b.x,
            top: 6,
            width: scattered ? 34 : b.w,
            height: scattered ? 14 : b.h,
            ["--fx" as string]: `${b.fx}px`,
            ["--fy" as string]: `${b.fy}px`,
            animationDelay: `${b.delay}ms`,
          }}
        >
          <Bat flying={scattered} />
        </div>
      ))}
    </div>
    </div>
  );
}
