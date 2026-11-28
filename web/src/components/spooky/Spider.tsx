"use client";

import { useEffect, useState } from "react";
import { pointer } from "@/components/motion/pointer";

/**
 * A spider that lowers itself on a thread from the top of its section when the visitor
 * sits still for a few seconds, and scurries back up the moment they move or scroll.
 */
export function Spider({ className = "", drop = 180, after = 4500 }: { className?: string; drop?: number; after?: number }) {
  const [down, setDown] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const id = window.setInterval(() => {
      const still = pointer().stillFor;
      setDown(still > after);
    }, 400);
    return () => window.clearInterval(id);
  }, [after]);

  return (
    <div aria-hidden="true" className={`pointer-events-none absolute top-0 z-10 w-6 ${className}`} style={{ ["--drop" as string]: `${drop}px` }}>
      <div className={`spider-thread ${down ? "is-down" : ""}`} />
      <div className={`spider-body ${down ? "is-down" : ""}`}>
        <svg viewBox="0 0 30 26" className="spider-legs h-6 w-7">
          <g stroke="#0A0D0B" strokeWidth="1.4" fill="none" strokeLinecap="round">
            <path d="M12 11L4 6 1 9M12 13L3 12 0 16M12 15L4 18 2 23M13 16L8 22 7 26" />
            <path d="M18 11l8-5 3 3M18 13l9-1 3 4M18 15l8 3 2 5M17 16l5 6 1 4" />
          </g>
          <ellipse cx="15" cy="15" rx="5" ry="6" fill="#0A0D0B" />
          <circle cx="15" cy="8.5" r="3.4" fill="#0A0D0B" />
          <circle cx="13.8" cy="8.2" r="0.8" fill="#E8A33D" />
          <circle cx="16.2" cy="8.2" r="0.8" fill="#E8A33D" />
        </svg>
      </div>
    </div>
  );
}
