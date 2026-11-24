"use client";

import Link from "next/link";
import { ECGLine } from "@/components/svg/ECGLine";

/** Moonlit graveyard skyline: headstones, a leaning cross and a bare tree. */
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
          <stop offset="0%" stopColor="#151412" />
          <stop offset="100%" stopColor="#0B0B0D" />
        </linearGradient>
      </defs>
      {/* far row */}
      <g fill="#221F1C">
        <path d="M120 200v-38a16 16 0 0 1 32 0v38z" />
        <path d="M300 205v-30h28v30z" />
        <path d="M520 202v-44a20 20 0 0 1 40 0v44z" />
        <path d="M980 204v-36a15 15 0 0 1 30 0v36z" />
        <path d="M1180 206v-28h24v28z" />
        <path d="M1320 200v-40a18 18 0 0 1 36 0v40z" />
      </g>
      {/* bare tree */}
      <g stroke="#141312" strokeLinecap="round" fill="none">
        <path d="M1240 214c4-40 2-74-10-108" strokeWidth="10" />
        <path d="M1233 140c-24-14-40-30-52-56M1236 120c22-18 32-36 36-60M1231 102c-6-18-6-30 0-46M1190 96c-10-4-18-10-24-20M1266 74c10-6 16-14 20-24" strokeWidth="4" />
      </g>
      <path d="M0 220c180-26 380-34 560-22s400 26 560 10 240-20 320-16v68H0z" fill="url(#hill)" />
      {/* near row */}
      <g fill="#13110F">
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
        <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_35%,#F3EFE8,#CFC8BB_55%,#8C867C)] opacity-90" />
        <div className="absolute left-[28%] top-[30%] h-[16%] w-[16%] rounded-full bg-ash-400/40" />
        <div className="absolute left-[58%] top-[52%] h-[10%] w-[10%] rounded-full bg-ash-400/35" />
        <div className="absolute left-[40%] top-[64%] h-[7%] w-[7%] rounded-full bg-ash-400/30" />
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="relative flex min-h-[100svh] items-start overflow-hidden pt-40 sm:pt-48">
      <Moon />
      <Graveyard />

      <div className="container relative z-10">
        <p className="eyebrow animate-rise">
          An afterlife consent layer for AI
        </p>
        <h1 className="mt-4 max-w-3xl text-balance text-display-xl text-bone">
          <span className="block animate-rise" style={{ animationDelay: "50ms" }}>
            When you die,
          </span>
          <span className="block animate-rise" style={{ animationDelay: "100ms" }}>
            who decides if AI
          </span>
          <span className="block animate-rise text-ember" style={{ animationDelay: "150ms" }}>
            brings you back?
          </span>
        </h1>
        <p
          className="mt-6 max-w-xl text-lg leading-relaxed text-ash-200 animate-rise"
          style={{ animationDelay: "200ms" }}
        >
          Write down while you are alive whether an AI may imitate you. After you die, your family decides
          who may talk to that copy, and any one of them can shut it off.
        </p>
        <div className="mt-8 flex flex-wrap gap-3 animate-rise" style={{ animationDelay: "250ms" }}>
          <Link href="/consent/create" className="btn-primary h-12 px-6 text-base">
            Write your rules
          </Link>
          <Link href="/demo" className="btn-secondary h-12 px-6 text-base">
            Watch a séance
          </Link>
        </div>
      </div>

      {/* A living heartbeat across the page */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-[17vh] z-0 opacity-50">
        <ECGLine isAlive className="h-20 w-full" />
      </div>

      <a
        href="#already"
        className="absolute bottom-6 left-1/2 z-10 -translate-x-1/2 text-center text-sm text-ash-400 transition-colors duration-150 hover:text-bone"
      >
        <span className="block">Follow Ana</span>
        <span className="mx-auto mt-2 block h-8 w-px bg-bone/20" />
      </a>
    </section>
  );
}
