"use client";

import { WrittenInView } from "@/components/motion/Written";
import { useEffect, useRef, useState } from "react";
import { Reveal } from "@/components/site/Reveal";
import { Spider } from "@/components/spooky/Spider";

/** One stroke style for all five glyphs. */
const G = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

const PARTS = [
  {
    name: "Consent contracts",
    does: "Your rules, your heartbeat and your heirs live in two contracts on Ethereum Sepolia. The consent token is soulbound while you live; summoning passes expire and can be revoked.",
    alone: "Alone, it can't keep a memory.",
    glyph: (
      <svg viewBox="0 0 24 24" className="h-6 w-6">
        <path {...G} d="M7 3h8l3 3v15H7z" />
        <path {...G} d="M10 9h5M10 12.5h5M10 16h3" />
      </svg>
    ),
  },
  {
    name: "Key custody",
    does: "Lighthouse Kavach holds the vault key in five shards and releases them only after it checks hasValidPass on-chain, on every request.",
    alone: "Alone, it can't tell who is allowed.",
    glyph: (
      <svg viewBox="0 0 24 24" className="h-6 w-6">
        <circle {...G} cx="8" cy="12" r="4" />
        <path {...G} d="M12 12h9M18 12v3M21 12v2" />
      </svg>
    ),
  },
  {
    name: "Sealed vault",
    does: "Memories are encrypted in your browser before anything is uploaded. What is stored is ciphertext only.",
    alone: "Alone, it can't check consent.",
    glyph: (
      <svg viewBox="0 0 24 24" className="h-6 w-6">
        <rect {...G} x="5" y="10" width="14" height="10" rx="2" />
        <path {...G} d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2" />
      </svg>
    ),
  },
  {
    name: "The persona",
    does: "A voice built only from the memories a valid pass releases. Every reply is signed with the pass that allowed it.",
    alone: "Alone, it can't prove it was permitted.",
    glyph: (
      <svg viewBox="0 0 24 24" className="h-6 w-6">
        <path {...G} d="M6 20V10a6 6 0 0 1 12 0v10l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5z" />
        <path {...G} d="M10 10h.01M14 10h.01" />
      </svg>
    ),
  },
  {
    name: "MCP server",
    does: "Any assistant that speaks MCP can ask, before it imitates someone, whether it may, and read the answer from the chain.",
    alone: "Alone, it has nothing to ask.",
    glyph: (
      <svg viewBox="0 0 24 24" className="h-6 w-6">
        <path {...G} d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4" />
      </svg>
    ),
  },
];

/**
 * How it works, as the Frankenstein category asks: five parts that were never built to work
 * together, sewn into one body. A thread stitches the patches as you scroll, and when the
 * last stitch is in, the body jolts alive.
 */
export function Stitched() {
  const sectionRef = useRef<HTMLElement>(null);
  const [sewn, setSewn] = useState(0);
  const [alive, setAlive] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setSewn(1);
      setAlive(true);
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      // stitching starts as the section rises past the lower third, done by the time it is centred
      const p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height * 0.75)));
      setSewn(p);
      if (p >= 1) setAlive(true);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  return (
    <section id="how" ref={sectionRef} className="relative py-32 sm:py-44">
      <Spider className="left-[62%] hidden lg:block" drop={200} after={5500} />
      {/* the jolt: one flash of lightning when the last stitch goes in */}
      <div aria-hidden="true" className={`stitch-flash pointer-events-none absolute inset-0 ${alive ? "is-alive" : ""}`} />

      <div className="container">
        <Reveal className="max-w-3xl">
          <p className="text-base text-ash-200">How it works</p>
          <h2 className="mt-4 text-[clamp(2.5rem,5.4vw,4.75rem)] leading-[1.02] text-bone">
            <WrittenInView text="Stitched from five parts that were never meant to work together" pace={80} />
          </h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ash-200">
            Under Ana&apos;s story, each part does one thing and fails on its own. Sewn together, they keep a promise
            none of them could keep alone.
          </p>
        </Reveal>

        <div className="relative mt-16">
          {/* the thread: a running stitch through every patch, sewn as you scroll */}
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 hidden h-10 w-full -translate-y-1/2 lg:block"
            viewBox="0 0 1000 40"
            preserveAspectRatio="none"
          >
            <path d="M0 20 H1000" stroke="#EAE3D2" strokeOpacity="0.08" strokeWidth="2" strokeDasharray="10 8" vectorEffect="non-scaling-stroke" />
            <path
              d="M0 20 H1000"
              stroke="#E8A33D"
              strokeWidth="2"
              strokeDasharray="10 8"
              vectorEffect="non-scaling-stroke"
              style={{ clipPath: `inset(0 ${(1 - sewn) * 100}% 0 0)` }}
            />
          </svg>

          <ol className="relative grid gap-6 lg:grid-cols-5 lg:gap-5">
            {PARTS.map((part, i) => {
              const sewnIn = sewn >= (i + 0.6) / PARTS.length;
              return (
                <li
                  key={part.name}
                  className={`stitch-patch relative rounded-xl bg-ash-900 p-6 ${sewnIn ? "is-sewn" : ""} ${alive ? "is-alive" : ""}`}
                  style={{ ["--tilt" as string]: `${[-1.6, 1.2, -0.8, 1.5, -1.1][i]}deg`, animationDelay: `${i * 70}ms` }}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-lg border border-bone/10 bg-ash-800 text-bone">
                    {part.glyph}
                  </span>
                  <h3 className="mt-5 text-[1.75rem] leading-tight text-bone">{part.name}</h3>
                  <p className="mt-3 text-[0.95rem] leading-relaxed text-ash-200">{part.does}</p>
                  <p className="mt-4 font-display text-lg italic text-ash-400">{part.alone}</p>
                </li>
              );
            })}
          </ol>
        </div>

        <p
          className={`mt-14 max-w-2xl font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight transition-colors duration-700 ${
            alive ? "text-amber" : "text-ash-600"
          }`}
          aria-live="polite"
        >
          {alive ? "Together, consent an AI cannot route around." : "Still stitching…"}
        </p>
      </div>
    </section>
  );
}
