"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HeartbeatMonitor } from "@/components/spooky/HeartbeatMonitor";
import { JackOLantern } from "@/components/spooky/JackOLantern";
import { BatRoost } from "@/components/spooky/BatRoost";
import { Spider } from "@/components/spooky/Spider";
import { Embers } from "@/components/motion/Embers";
import { useReducedMotion } from "@/components/motion/hooks";
import { HeroCandle, CANDLE_VIEWBOX, FLAME_Y, BURN_TRAVEL } from "./HeroCandle";

/** Churchyard skyline: headstones, a leaning cross and a bare yew, lit from the candle's side. */
function Graveyard() {
  return (
    <svg
      viewBox="0 0 1440 260"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-x-0 bottom-0 h-[34vh] w-full"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#111813" />
          <stop offset="100%" stopColor="#0A0F0C" />
        </linearGradient>
      </defs>
      {/* far row */}
      <g fill="#1A231D">
        <path d="M120 200v-38a16 16 0 0 1 32 0v38z" />
        <path d="M300 205v-30h28v30z" />
        <path d="M520 202v-44a20 20 0 0 1 40 0v44z" />
        <path d="M980 204v-36a15 15 0 0 1 30 0v36z" />
        <path d="M1180 206v-28h24v28z" />
        <path d="M1320 200v-40a18 18 0 0 1 36 0v40z" />
      </g>
      {/* bare tree */}
      <g stroke="#121A15" strokeLinecap="round" fill="none">
        <path d="M1240 214c4-40 2-74-10-108" strokeWidth="10" />
        <path d="M1233 140c-24-14-40-30-52-56M1236 120c22-18 32-36 36-60M1231 102c-6-18-6-30 0-46M1190 96c-10-4-18-10-24-20M1266 74c10-6 16-14 20-24" strokeWidth="4" />
      </g>
      <path d="M0 220c180-26 380-34 560-22s400 26 560 10 240-20 320-16v68H0z" fill="url(#hill)" />
      {/* near row */}
      <g fill="#0E1511">
        <path d="M210 240v-62a26 26 0 0 1 52 0v62z" />
        <g transform="rotate(-8 420 230)">
          <path d="M412 236v-70h16v70z" />
          <path d="M396 186h48v14h-48z" />
        </g>
        <path d="M700 242v-52h40v52z" />
        <path d="M860 240v-70a30 30 0 0 1 60 0v70z" />
        <path d="M1090 244v-46a22 22 0 0 1 44 0v46z" />
      </g>
    </svg>
  );
}

function Moon() {
  return (
    <div aria-hidden="true" className="absolute right-[5%] top-[12%] z-0 opacity-80 sm:right-[8%] sm:top-[16%] sm:opacity-100">
      <div className="relative h-20 w-20 sm:h-56 sm:w-56">
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_35%,#F3EFE8,#CFC8BB_55%,#93A58F)] opacity-90" />
        <div className="absolute left-[28%] top-[30%] h-[16%] w-[16%] rounded-full bg-ash-400/40" />
        <div className="absolute left-[58%] top-[52%] h-[10%] w-[10%] rounded-full bg-ash-400/35" />
        <div className="absolute left-[40%] top-[64%] h-[7%] w-[7%] rounded-full bg-ash-400/30" />
      </div>
    </div>
  );
}

const HEADLINE = ["When you die,", "who decides if AI", "brings you back?"];

/**
 * The hero is lit by one candle. It strikes on load, its light reveals the headline,
 * the light leans toward the pointer, and the candle burns down as you scroll past.
 *
 * One animation loop drives all of it by writing CSS variables (--burn, --lx/--ly, --mx/--my),
 * so scrolling never re-renders React. The loop sleeps while the hero is off screen.
 */
export function Hero() {
  const reduced = useReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const candleRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  const [lit, setLit] = useState(false);

  // Each heartbeat swells the candlelight for a moment.
  useEffect(() => {
    const glow = glowRef.current;
    if (!glow || reduced) return;
    const onBeat = () => {
      glow.animate([{ opacity: 0.72 }, { opacity: 1, offset: 0.18 }, { opacity: 0.72 }], { duration: 700, easing: "ease-out" });
    };
    window.addEventListener("dnr:beat", onBeat);
    return () => window.removeEventListener("dnr:beat", onBeat);
  }, [reduced]);

  // Strike the match a beat after the page settles.
  useEffect(() => {
    if (reduced) {
      setLit(true);
      return;
    }
    const t = window.setTimeout(() => setLit(true), 650);
    return () => window.clearTimeout(t);
  }, [reduced]);

  useEffect(() => {
    const section = sectionRef.current;
    const head = headRef.current;
    const candle = candleRef.current;
    if (!section || !head || !candle) return;

    const still = reduced;
    const follows = !still && !window.matchMedia("(pointer: coarse)").matches;
    let burn = 0;
    let x = -1;
    let y = -1;
    let tx = 0;
    let ty = 0;
    let over = false;
    let visible = true;
    let frame = 0;

    // The flame's position on screen, wherever the wax has burned down to.
    const flame = () => {
      const r = candle.getBoundingClientRect();
      const k = r.height / CANDLE_VIEWBOX.h;
      return { x: r.left + r.width / 2, y: r.top + (FLAME_Y + burn * BURN_TRAVEL) * k };
    };
    // Where the light rests when nobody points: over the headline, toward the flame.
    const rest = () => {
      const f = flame();
      const h = head.getBoundingClientRect();
      const wide = window.innerWidth >= 1024;
      return wide ? { x: h.left + h.width * 0.72, y: h.top + h.height * 0.45 } : { x: f.x, y: f.y };
    };

    const step = () => {
      frame = 0;
      const s = section.getBoundingClientRect();
      // burn: 0 at the top of the page, 1 once the hero has scrolled two-thirds away
      burn = still ? 0 : Math.min(1, Math.max(0, -s.top / (s.height * 0.66)));
      section.style.setProperty("--burn", burn.toFixed(4));

      if (!over || !follows) {
        const r = rest();
        tx = r.x;
        ty = r.y;
      }
      if (x < 0 || !follows) {
        x = tx;
        y = ty;
      } else {
        x += (tx - x) * 0.08;
        y += (ty - y) * 0.08;
      }
      const h = head.getBoundingClientRect();
      const f = flame();
      section.style.setProperty("--lx", `${(f.x * 0.5 + x * 0.5 - s.left).toFixed(1)}px`);
      section.style.setProperty("--ly", `${(f.y * 0.5 + y * 0.5 - s.top).toFixed(1)}px`);
      head.style.setProperty("--mx", `${(x - h.left).toFixed(1)}px`);
      head.style.setProperty("--my", `${(y - h.top).toFixed(1)}px`);

      // keep easing toward the target while the light is still travelling
      if (visible && follows && (Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5)) {
        frame = requestAnimationFrame(step);
      }
    };
    const kick = () => {
      if (!frame && visible) frame = requestAnimationFrame(step);
    };

    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      over = true;
      kick();
    };
    const onLeave = () => {
      over = false;
      kick();
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      kick();
    });
    io.observe(section);

    step();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    if (follows) {
      section.addEventListener("pointermove", onMove);
      section.addEventListener("pointerleave", onLeave);
    }
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerleave", onLeave);
    };
  }, [reduced]);

  return (
    <section ref={sectionRef} className="hero-light relative min-h-[100svh] overflow-hidden" data-lit={lit}>
      {/* the candle's light on everything in the room */}
      <div ref={glowRef} aria-hidden="true" className="hero-glow pointer-events-none absolute inset-0" />

      {/* bats roosting under the eaves, and a spider that drops if you linger */}
      <BatRoost className="absolute right-[4%] top-[30vh] z-20 hidden origin-top-right scale-150 lg:block" />
      <Spider className="left-[44%] hidden lg:block" drop={210} />

      <Graveyard />

      <div className="container relative z-10 grid min-h-[100svh] content-center gap-6 pb-40 pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.5fr)] lg:items-center lg:gap-8 lg:pt-28">
        <div>
          <p className="hero-step text-base text-ash-200" style={{ animationDelay: "200ms" }}>
            An afterlife consent layer for AI
          </p>

          <div ref={headRef} className="relative mt-5">
            {/* the headline as it reads in the dark: real text, readable without the light */}
            <h1 className="hero-type text-ash-400">
              {HEADLINE.map((line, i) => (
                <span key={line} className="hero-line block" style={{ animationDelay: `${300 + i * 140}ms` }}>
                  {line}
                </span>
              ))}
            </h1>
            {/* the same words where the candlelight falls on them */}
            <div aria-hidden="true" className="hero-type hero-lit pointer-events-none absolute inset-0">
              {HEADLINE.map((line, i) => (
                <span key={line} className="hero-line block" style={{ animationDelay: `${300 + i * 140}ms` }}>
                  {line}
                </span>
              ))}
            </div>
          </div>

          <p className="hero-step mt-8 max-w-[34rem] text-lg leading-relaxed text-ash-200" style={{ animationDelay: "900ms" }}>
            Write down while you are alive whether an AI may imitate you. After you die, your family decides
            who may talk to that copy, and any one of them can shut it off.
          </p>
          <div className="hero-step mt-9 flex flex-wrap gap-3" style={{ animationDelay: "1050ms" }}>
            <Link href="/consent/create" className="btn-primary h-12 px-6 text-base">
              Write your rules
            </Link>
            <Link href="/demo" className="btn-secondary h-12 px-6 text-base">
              Watch a séance
            </Link>
          </div>
        </div>

        {/* the candle: the only light on the page. It stays put and burns down in place. */}
        <div
          ref={candleRef}
          aria-hidden="true"
          className="pointer-events-none relative order-first mt-4 h-[26vh] w-[8vh] lg:order-none lg:mx-auto lg:mt-0 lg:h-[66vh] lg:w-[20.3vh]"
        >
          {/* sparks ride down with the flame: the wrapper moves by the same share of the candle's height */}
          <div className="absolute inset-0" style={{ transform: `translateY(calc(var(--burn, 0) * ${((BURN_TRAVEL / CANDLE_VIEWBOX.h) * 100).toFixed(2)}%))` }}>
            <Embers
              active={lit}
              origin={{ x: 0.5, y: 0.75 }}
              className="absolute -top-[30%] left-1/2 h-[50%] w-[260%] -translate-x-1/2"
            />
          </div>
          <HeroCandle className="relative h-full w-full" />
        </div>
      </div>

      {/* a living heartbeat along the ground: it quickens when you rush */}
      <HeartbeatMonitor className="absolute inset-x-0 bottom-[13vh] z-0 h-28 opacity-80" />

      {/* pumpkins among the graves, watching */}
      <JackOLantern className="absolute bottom-[3vh] left-[6%] z-10 h-20 w-24 sm:h-24 sm:w-28" />
      <JackOLantern mood="gape" className="absolute bottom-[5vh] right-[30%] z-10 hidden h-14 w-16 md:block" />

      <a
        href="#already"
        className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 text-center text-sm text-ash-400 transition-colors duration-150 hover:text-bone"
      >
        <span className="block">Follow Ana</span>
        <span className="hero-thread mx-auto mt-2 block h-10 w-px" />
      </a>
    </section>
  );
}
