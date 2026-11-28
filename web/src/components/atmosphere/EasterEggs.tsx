"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Hidden Halloween details. Each one is opt-in (triggered by the visitor),
 * never covers content or state, and respects prefers-reduced-motion.
 *
 *  - Konami code: a colony of bats crosses the screen
 *  - Type "boo" (outside a text field): a ghost rises and answers
 *  - 00:00 to 00:59 local time: the witching hour
 *  - Leave the tab: the title pleads for you to come back
 *  - 90s idle: a ghost peeks in from the edge
 *  - Knock 13 times on the logo (dispatches "dnr:knock"): something knocks back
 *  - Open the console: a note for the curious
 */

const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
const IDLE_MS = 90_000;

function Bat({ delay, top, scale }: { delay: number; top: string; scale: number }) {
  return (
    <div className="absolute left-0 animate-bat-fly" style={{ top, animationDelay: `${delay}ms` }}>
      {/* scale lives on an inner wrapper: the flight animation owns the outer transform */}
      <div style={{ transform: `scale(${scale})` }}>
      <svg width="96" height="46" viewBox="0 0 54 26" className="text-bone/85 drop-shadow-[0_0_12px_rgba(0,0,0,0.8)]">
        <g className="origin-center animate-wing-flap">
          <path
            fill="currentColor"
            d="M27 9c-1.6-3-4-4.6-6.8-4.6 1.2 1.6 1.4 3.2.6 4.6C17.6 6 12.8 4.6 7.6 5.4c2.2 1.2 3.4 2.8 3.6 4.6C8 9 4.4 9.6.8 12.2c5.4-.4 9.6.6 12.6 3 1.8-1.8 4-2.4 6.6-1.8 1.4 1.4 3.6 2.4 7 2.4s5.6-1 7-2.4c2.6-.6 4.8 0 6.6 1.8 3-2.4 7.2-3.4 12.6-3-3.6-2.6-7.2-3.2-10.4-2.2.2-1.8 1.4-3.4 3.6-4.6-5.2-.8-10 .6-13.2 3.6-.8-1.4-.6-3 .6-4.6C31 4.4 28.6 6 27 9z"
          />
        </g>
        <circle cx="25" cy="12" r="0.9" fill="#E8A33D" />
        <circle cx="29" cy="12" r="0.9" fill="#E8A33D" />
      </svg>
      </div>
    </div>
  );
}

function Ghost({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 72" className={className} aria-hidden="true">
      <path
        d="M30 2C15 2 6 13 6 28v38l8-6 8 6 8-6 8 6 8-6 8 6V28C54 13 45 2 30 2z"
        fill="rgba(234,227,210,0.9)"
      />
      <ellipse cx="22" cy="28" rx="3.4" ry="5" fill="#0A0F0C" />
      <ellipse cx="38" cy="28" rx="3.4" ry="5" fill="#0A0F0C" />
      <ellipse cx="30" cy="42" rx="4" ry="5.5" fill="#0A0F0C" />
    </svg>
  );
}

export function EasterEggs() {
  const [bats, setBats] = useState(false);
  const [boo, setBoo] = useState(false);
  const [peek, setPeek] = useState(false);
  const [whisper, setWhisper] = useState<string | null>(null);
  const keys = useRef<string[]>([]);
  const typed = useRef("");
  const knocks = useRef(0);
  const knockTimer = useRef<number>();

  const say = useCallback((text: string, ms = 4200) => {
    setWhisper(text);
    window.setTimeout(() => setWhisper((w) => (w === text ? null : w)), ms);
  }, []);

  // Konami code and "boo"
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      keys.current = [...keys.current, e.key].slice(-KONAMI.length);
      if (KONAMI.every((k, i) => keys.current[i]?.toLowerCase() === k.toLowerCase())) {
        keys.current = [];
        setBats(true);
        say("The colony has been summoned. They consented.");
        window.setTimeout(() => setBats(false), 8000);
      }

      if (!typing && e.key.length === 1) {
        typed.current = (typed.current + e.key.toLowerCase()).slice(-3);
        if (typed.current === "boo") {
          typed.current = "";
          setBoo(true);
          say("Boo to you too. I was never given a pass, so that is all I can say.");
          window.setTimeout(() => setBoo(false), 3600);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [say]);

  // Witching hour
  useEffect(() => {
    const check = () => {
      const witching = new Date().getHours() === 0;
      document.documentElement.toggleAttribute("data-witching", witching);
    };
    check();
    const id = window.setInterval(check, 60_000);
    if (new Date().getHours() === 0) say("It is the witching hour. The stones are listening.", 6000);
    return () => window.clearInterval(id);
  }, [say]);

  // Leaving the tab
  useEffect(() => {
    let original = document.title;
    const onVis = () => {
      if (document.hidden) {
        original = document.title;
        document.title = "Don't leave us in the dark…";
      } else {
        document.title = original;
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Idle ghost
  useEffect(() => {
    let timer = window.setTimeout(() => setPeek(true), IDLE_MS);
    const reset = () => {
      setPeek(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setPeek(true), IDLE_MS);
    };
    const events = ["pointermove", "keydown", "scroll", "touchstart"];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, []);

  // Thirteen knocks on the logo
  useEffect(() => {
    const onKnock = () => {
      knocks.current += 1;
      window.clearTimeout(knockTimer.current);
      knockTimer.current = window.setTimeout(() => (knocks.current = 0), 2500);
      if (knocks.current === 13) {
        knocks.current = 0;
        say("Thirteen knocks. Something knocked back, three times, from below.");
        document.documentElement.setAttribute("data-knocked", "");
        window.setTimeout(() => document.documentElement.removeAttribute("data-knocked"), 1200);
      }
    };
    window.addEventListener("dnr:knock", onKnock);
    return () => window.removeEventListener("dnr:knock", onKnock);
  }, [say]);

  // A note for whoever opens the console
  useEffect(() => {
    console.log(
      "%c  ⚰  Do Not Resurrect  %c\nYou opened the crypt. The contracts are verified on Etherscan, the vault rule is hasValidPass().\nThe dead keep a few other secrets: try ↑ ↑ ↓ ↓ ← → ← → B A, or say boo.",
      "font: 600 14px Georgia, serif; color: #0A0F0C; background: #E8A33D; padding: 4px 8px; border-radius: 4px;",
      "color: #C4C9B8; font: 12px ui-monospace, monospace; line-height: 1.6;"
    );
  }, []);

  return (
    <>
      {bats && (
        <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
          {[0, 280, 520, 760, 1100, 1450, 1800].map((d, i) => (
            <Bat key={d} delay={d} top={`${8 + ((i * 11) % 40)}%`} scale={0.6 + ((i * 7) % 5) / 10} />
          ))}
        </div>
      )}

      {boo && (
        <div aria-hidden="true" className="pointer-events-none fixed bottom-0 left-1/2 z-[60] -translate-x-1/2">
          <div className="animate-[rise_1.2s_cubic-bezier(0.2,0.7,0.1,1)_both]">
            <Ghost className="h-28 w-24 animate-float" />
          </div>
        </div>
      )}

      {/* the ghost waits just past the right edge; the clip keeps it from widening the page */}
      <div aria-hidden="true" className="pointer-events-none fixed bottom-24 right-0 z-[55] h-24 w-24 overflow-hidden">
        <div
          className={`absolute bottom-0 right-0 transition-transform [transition-duration:1400ms] ease-out ${
            peek ? "translate-x-[30%]" : "translate-x-[120%]"
          }`}
        >
          <Ghost className="h-20 w-16 -rotate-12 opacity-80" />
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 left-1/2 z-[70] max-w-[90vw] -translate-x-1/2 transition-[transform,opacity] duration-300 ease-quiet ${
          whisper ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
        }`}
      >
        {whisper && (
          <p className="rounded-lg border border-bone/10 bg-ash-800 px-5 py-2.5 text-center font-display text-lg text-bone">
            {whisper}
          </p>
        )}
      </div>
    </>
  );
}
