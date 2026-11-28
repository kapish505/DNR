"use client";

import { useEffect, useRef } from "react";
import { Reveal } from "@/components/site/Reveal";
import { Spider } from "@/components/spooky/Spider";

const LINES = [
  "You can already pay to talk with a chatbot of someone who died.",
  "Upload a few years of someone's texts and a model will answer in their voice.",
  "The person it imitates usually never agreed to it.",
  "Their family has no way to switch it off.",
];

const GAPS = [
  ["Consent has nowhere to live", "There is no shared record an AI company could check before recreating someone."],
  ["A will is not an opt-out", "Refusing today means hoping every company reads, and honours, a line in your will."],
  ["Families get no off switch", "Once a copy is running, the people you trusted cannot make it stop."],
];

/**
 * Four sentences read by the light of a candle carried down the page: each line warms
 * as it passes the middle of the screen and cools again after. The last one stays lit.
 */
export function AlreadyHappening() {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const lines = Array.from(list.querySelectorAll<HTMLElement>("[data-line]"));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      lines.forEach((l) => l.style.setProperty("--lit", "1"));
      return;
    }
    let frame = 0;
    const measure = () => {
      frame = 0;
      const mid = window.innerHeight * 0.5;
      lines.forEach((line, i) => {
        const r = line.getBoundingClientRect();
        const centre = r.top + r.height / 2;
        const d = Math.abs(centre - mid) / (window.innerHeight * 0.45);
        let lit = Math.max(0, 1 - d * d);
        // once the reader is past the last line, it keeps burning
        if (i === lines.length - 1 && centre < mid) lit = 1;
        line.style.setProperty("--lit", lit.toFixed(3));
      });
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
    <section id="already" className="relative py-32 sm:py-48">
      <Spider className="right-[12%] hidden lg:block" drop={260} />
      <div className="container">
        <Reveal>
          <p className="text-base text-ash-200">It is already happening</p>
        </Reveal>
        <div ref={listRef} className="mt-10 space-y-10 sm:space-y-16">
          {LINES.map((text, i) => (
            <p
              key={text}
              data-line
              className={`carried-line max-w-5xl font-display text-[clamp(2rem,4.6vw,4.25rem)] leading-[1.06] ${
                i === LINES.length - 1 ? "carried-line-last" : ""
              }`}
            >
              {text}
            </p>
          ))}
        </div>
        <div className="mt-28 grid gap-10 border-t border-bone/10 pt-12 sm:grid-cols-3">
          {GAPS.map(([title, body], i) => (
            <Reveal key={title} delay={i * 90}>
              <h3 className="font-sans text-lg font-medium text-bone">{title}</h3>
              <p className="mt-2 max-w-sm leading-relaxed text-ash-200">{body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
