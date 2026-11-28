"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { onPointer, pointer } from "@/components/motion/pointer";
import { Written } from "@/components/motion/Written";

/**
 * The resident ghost. On every page it flies in along a curved path, trailing afterimages,
 * and settles in the bottom-left corner to say where you are and what to do next.
 * It speaks on its own the first time you visit a page (remembered per visitor) on wider
 * screens; otherwise it waits to be tapped. Tapping it, or leaving it alone for a while,
 * sends it round a loop. Under reduced motion it simply sits in its corner.
 */

type Mood = "calm" | "happy" | "scared" | "sleepy";

/**
 * A sheet-ghost with a hem that ripples. Its pupils follow the pointer (pupilsRef is moved
 * from outside), and its face changes with its mood: content, delighted and blushing,
 * frightened, or dozing with a trail of z's.
 */
function FlyingGhost({ className = "", mood = "calm", pupilsRef }: { className?: string; mood?: Mood; pupilsRef?: React.Ref<SVGGElement> }) {
  const hemA = "M32 4C16 4 8 16 8 30v28q5 7 10 0t10 0t8 0t10 0t10 0V30C56 16 48 4 32 4Z";
  const hemB = "M32 4C16 4 8 16 8 30v28q5 -5 10 0t10 0t8 0t10 0t10 0V30C56 16 48 4 32 4Z";
  const sleepy = mood === "sleepy";
  const scared = mood === "scared";
  return (
    <svg viewBox="0 0 64 72" className={className} aria-hidden="true" overflow="visible">
      <defs>
        <radialGradient id="gg-body" cx="45%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#FBF8EF" />
          <stop offset="60%" stopColor="#E3DDCB" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#C9C9B6" stopOpacity="0.55" />
        </radialGradient>
      </defs>
      <path d={hemA} fill="url(#gg-body)">
        <animate attributeName="d" values={`${hemA};${hemB};${hemA}`} dur={scared ? "0.5s" : "1.3s"} repeatCount="indefinite" />
      </path>
      {/* little arms: up in fright, down when dozing */}
      <path d={scared ? "M9 30c-5-3-8-8-7-12 3 2 5 5 7 7z" : "M9 34c-5 1-7 4-7 7 3-1 5-2 7-2z"} fill="#E3DDCB" opacity="0.9" />
      <path d={scared ? "M55 30c5-3 8-8 7-12-3 2-5 5-7 7z" : "M55 34c5 1 7 4 7 7-3-1-5-2-7-2z"} fill="#E3DDCB" opacity="0.9" />

      {sleepy ? (
        <>
          <path d="M19 28q5 4 10 0M35 28q5 4 10 0" stroke="#0A0F0C" strokeWidth="2" fill="none" strokeLinecap="round" />
          <g className="ghost-zzz" fill="#C9D3C2" fontFamily="var(--font-display), Georgia, serif" fontStyle="italic">
            <text x="50" y="10" fontSize="9">z</text>
            <text x="57" y="2" fontSize="7">z</text>
          </g>
        </>
      ) : (
        <>
          <ellipse cx="24" cy="27" rx={scared ? 4.4 : 3.4} ry={scared ? 5.6 : 4.4} fill="#0A0F0C">
            <animate attributeName="ry" values="4.4;4.4;0.5;4.4" keyTimes="0;0.92;0.96;1" dur="4.5s" repeatCount="indefinite" />
          </ellipse>
          <ellipse cx="40" cy="27" rx={scared ? 4.4 : 3.4} ry={scared ? 5.6 : 4.4} fill="#0A0F0C">
            <animate attributeName="ry" values="4.4;4.4;0.5;4.4" keyTimes="0;0.92;0.96;1" dur="4.5s" repeatCount="indefinite" />
          </ellipse>
          {/* the glints that look at you */}
          <g ref={pupilsRef}>
            <circle cx="25" cy="25.5" r="1.2" fill="#F4EFE2" />
            <circle cx="41" cy="25.5" r="1.2" fill="#F4EFE2" />
          </g>
        </>
      )}

      {mood === "happy" && (
        <>
          <ellipse cx="18" cy="35" rx="4" ry="2.2" fill="#E89A8A" opacity="0.55" />
          <ellipse cx="46" cy="35" rx="4" ry="2.2" fill="#E89A8A" opacity="0.55" />
          <path d="M26 37q6 6 12 0" stroke="#0A0F0C" strokeWidth="2" fill="none" strokeLinecap="round" />
        </>
      )}
      {mood === "calm" && <ellipse cx="32" cy="38" rx="3.2" ry="3.8" fill="#0A0F0C" opacity="0.85" />}
      {scared && <ellipse cx="32" cy="40" rx="4.6" ry="6" fill="#0A0F0C" />}
      {sleepy && <ellipse cx="32" cy="38" rx="2.4" ry="1.6" fill="#0A0F0C" opacity="0.8" />}
    </svg>
  );
}

interface Hint {
  say: string;
  next?: { label: string; href: string };
}

function hintFor(path: string): Hint | null {
  if (path === "/")
    return {
      say: "Boo. Sorry, habit. This is where the dead get a say about AI. Start by writing your own rules; it takes two minutes.",
      next: { label: "Write my rules", href: "/consent/create" },
    };
  if (path === "/consent/create")
    return {
      say: "Tick what an AI may use, name the heirs who speak for you, then seal it. Nothing is final while you're alive.",
    };
  if (/^\/consent\/\d+\/attest$/.test(path))
    return {
      say: "Each heir lights one candle. When enough are lit, the record becomes a headstone, and that can never be undone. No pressure.",
    };
  if (/^\/consent\/\d+$/.test(path))
    return {
      say: "This is your stone while you live. Check in now and then so nobody mistakes you for one of us.",
    };
  if (/^\/estate\/\d+$/.test(path))
    return {
      say: "Heirs work from here: grant a pass, approve one, or blow out a candle. One heir's revoke silences the persona mid-sentence.",
    };
  if (/^\/seance\/\d+$/.test(path))
    return {
      say: "Speak plainly. The persona only knows what was sealed, and it vanishes the moment an heir says stop.",
    };
  if (path === "/audit")
    return {
      say: "Every grant and revoke, read straight from the chain. Nobody can edit this page, not even us. Believe me, I tried.",
    };
  if (path === "/registrar")
    return {
      say: "You were trusted to tell the truth. Confirm only a death you have verified; after you, the owner still gets time to object.",
    };
  if (path === "/demo")
    return {
      say: "Revoke on the left. Watch the voice on the right go quiet.",
    };
  return null;
}

const SEEN_KEY = "dnr-ghost-seen";

function readSeen(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
  } catch {
    return [];
  }
}

function markSeen(key: string) {
  try {
    const seen = readSeen();
    if (!seen.includes(key)) localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, key]));
  } catch {
    // private mode or blocked storage: the ghost just speaks again next time
  }
}

const GHOST = { w: 64, h: 72 };
const TRAILS = 3;

/** The corner the ghost rests in, as the centre point of the ghost. */
function perchPoint() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return { x: w < 640 ? 44 : 64, y: h - (w < 640 ? 70 : 92) };
}

/** Swooping in from beyond the right edge, dipping through the page, and curling into the corner. */
function entrancePath() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const p = perchPoint();
  return `M ${w + 90} ${h * 0.22} C ${w * 0.72} ${h * 0.02}, ${w * 0.62} ${h * 0.62}, ${w * 0.44} ${h * 0.42} S ${w * 0.14} ${h * 0.08}, ${w * 0.1} ${h * 0.4} S ${p.x + 40} ${p.y + 30}, ${p.x} ${p.y}`;
}

/** A loop-the-loop that starts and ends in the corner. */
function loopPath() {
  const p = perchPoint();
  return `M ${p.x} ${p.y} C ${p.x + 170} ${p.y - 30}, ${p.x + 230} ${p.y - 270}, ${p.x + 100} ${p.y - 280} S ${p.x - 40} ${p.y - 90}, ${p.x} ${p.y}`;
}

function restPath() {
  const p = perchPoint();
  return `M ${p.x} ${p.y} h 0.01`;
}

/** Where each page points next, when its hint does not say. */
function nextFor(path: string): { label: string; href: string } {
  if (path === "/") return { label: "Write my rules", href: "/consent/create" };
  if (path === "/consent/create") return { label: "Watch a séance first", href: "/demo" };
  if (path === "/demo") return { label: "Write my own rules", href: "/consent/create" };
  if (path === "/audit") return { label: "Write the next entry", href: "/consent/create" };
  return { label: "Read the Book of the Dead", href: "/audit" };
}

/** The easter eggs, hinted at the way a ghost would. */
const SECRETS = [
  "Type b, o, o anywhere that isn't a text box. Someone may answer.",
  "Knock on the headstone in the corner thirteen times. Something knocks back.",
  "Up, up, down, down, left, right, left, right, B, A. The colony has been waiting.",
  "Come back between midnight and one. The candles burn lower then.",
  "Leave the tab. We notice.",
  "Sit perfectly still for a minute and a half. You won't be alone.",
  "Open the console. The crypt has a note for whoever looks.",
];

const TICKLES = ["Hee. That tickles.", "Careful, I'm mostly air.", "Boo. Sorry, reflex.", "Oh! Hello, warm hands."];

export function GhostGuide() {
  const path = usePathname() || "/";
  const hint = hintFor(path);
  // Pages share a hint per route shape, not per token
  const key = path.replace(/\d+/g, ":id");
  const hasHint = hint !== null;
  const [open, setOpen] = useState(false);
  const [flying, setFlying] = useState(false);
  const [mood, setMood] = useState<Mood>("calm");
  const [say, setSay] = useState<string>("");
  const [quip, setQuip] = useState<string | null>(null);
  const ghostRef = useRef<HTMLButtonElement>(null);
  const pupilsRef = useRef<SVGGElement>(null);
  const trailRefs = useRef<(HTMLDivElement | null)[]>([]);
  const reducedRef = useRef(false);
  const flyingRef = useRef(false);
  const lastQuip = useRef(0);
  const secretIdx = useRef(Math.floor(Math.random() * SECRETS.length));

  /** A short remark in a small bubble, rate-limited so it never chatters. */
  const remark = useCallback((text: string, gap = 4000) => {
    const now = Date.now();
    if (now - lastQuip.current < gap) return;
    lastQuip.current = now;
    setQuip(text);
    window.setTimeout(() => setQuip((q) => (q === text ? null : q)), 2800);
  }, []);

  /** Send the ghost (and its afterimages) along a path, then rest in the corner. */
  const fly = useCallback((d: string, duration: number, onLand?: () => void) => {
    const ghost = ghostRef.current;
    if (!ghost) return;
    const els = [ghost, ...trailRefs.current.filter(Boolean)] as HTMLElement[];
    if (reducedRef.current) {
      els.forEach((el) => {
        el.style.setProperty("offset-path", `path('${restPath()}')`);
        el.style.setProperty("offset-distance", "100%");
      });
      onLand?.();
      return;
    }
    flyingRef.current = true;
    setFlying(true);
    els.forEach((el) => {
      el.getAnimations().forEach((a) => a.cancel());
      el.style.setProperty("offset-path", `path('${d}')`);
    });
    const anims = els.map((el, i) =>
      el.animate([{ offsetDistance: "0%" }, { offsetDistance: "100%" }] as Keyframe[], {
        duration,
        delay: i * 70,
        easing: "cubic-bezier(0.45, 0, 0.2, 1)",
        fill: "forwards",
      })
    );
    anims[0].finished
      .then(() => {
        flyingRef.current = false;
        setFlying(false);
        els.forEach((el) => {
          el.getAnimations().forEach((a) => a.cancel());
          el.style.setProperty("offset-path", `path('${restPath()}')`);
          el.style.setProperty("offset-distance", "100%");
        });
        onLand?.();
      })
      .catch(() => {
        // cancelled by a newer flight
      });
  }, []);

  // Every page: fly in, then speak the first time this page is visited (on wide screens).
  useEffect(() => {
    if (!hasHint) return;
    reducedRef.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setOpen(false);
    const speak = !readSeen().includes(key) && window.innerWidth >= 640;
    let hide = 0;
    const start = window.setTimeout(() => {
      fly(entrancePath(), window.innerWidth < 640 ? 2600 : 4200, () => {
        if (!speak) return;
        setSay(hint?.say ?? "");
        setOpen(true);
        markSeen(key);
        hide = window.setTimeout(() => setOpen(false), 14000);
      });
    }, 900);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(hide);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, hasHint, fly]);

  // Keep the corner in the corner when the window changes size.
  useEffect(() => {
    const onResize = () => {
      if (flyingRef.current) return;
      const els = [ghostRef.current, ...trailRefs.current].filter(Boolean) as HTMLElement[];
      els.forEach((el) => el.style.setProperty("offset-path", `path('${restPath()}')`));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Aware: its glints follow the pointer, and a fast swipe at it makes it dodge.
  useEffect(() => {
    if (!hasHint) return;
    return onPointer((s) => {
      const g = ghostRef.current;
      const pupils = pupilsRef.current;
      if (!g || !s.active) return;
      const r = g.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height * 0.38;
      const dx = s.x - cx;
      const dy = s.y - cy;
      const d = Math.max(1, Math.hypot(dx, dy));
      pupils?.setAttribute("transform", `translate(${((dx / d) * 1.6).toFixed(2)} ${((dy / d) * 1.4).toFixed(2)})`);
      if (!flyingRef.current && !reducedRef.current && s.speed > 22 && d < 110) {
        remark("Missed me.", 5000);
        const p = perchPoint();
        fly(`M ${p.x} ${p.y} C ${p.x + 50} ${p.y - 120}, ${p.x + 140} ${p.y - 70}, ${p.x + 120} ${p.y - 14} S ${p.x + 24} ${p.y + 10}, ${p.x} ${p.y}`, 1300);
      }
    });
  }, [hasHint, fly, remark]);

  // Moods: it dozes when you go quiet, startles awake, frets at wild scrolling,
  // and screams when the skeleton is shattered.
  useEffect(() => {
    if (!hasHint) return;
    const tick = window.setInterval(() => {
      const still = pointer().stillFor;
      setMood((m) => {
        if (m !== "sleepy" && still > 25000 && !open) return "sleepy";
        if (m === "sleepy" && still < 1200) {
          remark("Mm? I'm awake. I'm awake.", 0);
          return "calm";
        }
        return m;
      });
    }, 800);
    let lastY = window.scrollY;
    let lastT = performance.now();
    const onScroll = () => {
      const now = performance.now();
      const v = Math.abs(window.scrollY - lastY) / Math.max(1, now - lastT);
      lastY = window.scrollY;
      lastT = now;
      if (v > 4) {
        setMood("scared");
        remark("Slow down, I can't keep up.", 9000);
        window.setTimeout(() => setMood((m) => (m === "scared" ? "calm" : m)), 1400);
      }
    };
    const onShatter = () => {
      setMood("scared");
      remark("Put him back together!", 0);
      window.setTimeout(() => setMood((m) => (m === "scared" ? "calm" : m)), 2200);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("dnr:shatter", onShatter);
    return () => {
      window.clearInterval(tick);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("dnr:shatter", onShatter);
    };
  }, [hasHint, open, remark]);

  // Left alone, the ghost gets restless and goes round a loop now and then.
  useEffect(() => {
    if (!hasHint || open || flying || mood === "sleepy") return;
    const t = window.setTimeout(() => fly(loopPath(), 2600), 40000);
    return () => window.clearTimeout(t);
  }, [hasHint, open, flying, mood, fly]);

  if (!hint) return null;

  // The séance has a sticky input bar at the bottom: the bubble sits above it
  const bubbleLift = path.startsWith("/seance/") ? "bottom-48" : "bottom-36";
  const next = hint.next ?? nextFor(path);

  const onGhost = () => {
    if (flyingRef.current) return;
    if (open) {
      setOpen(false);
      return;
    }
    setMood("happy");
    setQuip(null);
    fly(loopPath(), 2000, () => {
      setSay(hint.say);
      setOpen(true);
      setMood("calm");
    });
  };

  const ask = (what: "where" | "next" | "secret") => {
    if (what === "where") setSay(hint.say);
    if (what === "next") setSay(`If I were still alive, I'd go here next: ${next.label.toLowerCase()}.`);
    if (what === "secret") {
      secretIdx.current = (secretIdx.current + 1) % SECRETS.length;
      setSay(SECRETS[secretIdx.current]);
    }
  };

  return (
    <div data-ghost-guide className="pointer-events-none fixed inset-0 z-40">
      {/* afterimages that follow a beat behind while it flies */}
      {Array.from({ length: TRAILS }, (_, i) => (
        <div
          key={i}
          ref={(el) => {
            trailRefs.current[i] = el;
          }}
          aria-hidden="true"
          className="ghost-flier transition-opacity duration-300"
          style={{ width: GHOST.w, height: GHOST.h, opacity: flying ? 0.22 - i * 0.06 : 0 }}
        >
          <FlyingGhost className="h-full w-full blur-[1px]" mood={mood} />
        </div>
      ))}

      <button
        ref={ghostRef}
        onClick={onGhost}
        onPointerEnter={() => {
          if (flyingRef.current || open) return;
          setMood((m) => (m === "sleepy" ? m : "happy"));
          remark(TICKLES[Math.floor(Math.random() * TICKLES.length)]);
        }}
        onPointerLeave={() => setMood((m) => (m === "happy" ? "calm" : m))}
        aria-expanded={open}
        aria-label={open ? "Close the ghost's chat" : "Talk to the ghost"}
        className="ghost-flier pointer-events-auto rounded-full focus-visible:ring-offset-0"
        style={{ width: GHOST.w, height: GHOST.h }}
      >
        <span className={`block h-full w-full ${flying ? "ghost-sway" : mood === "scared" ? "ghost-shiver" : mood === "sleepy" ? "ghost-doze" : "ghost-bob"}`}>
          <FlyingGhost className="h-full w-full" mood={mood} pupilsRef={pupilsRef} />
        </span>
      </button>

      {/* a passing remark */}
      {quip && !open && (
        <p
          role="status"
          className="ghost-quip pointer-events-none fixed left-[84px] max-w-[14rem] rounded-xl rounded-bl-sm border border-bone/15 bg-[#121A15]/95 px-3 py-2 font-display text-base italic text-bone"
          style={{ bottom: path.startsWith("/seance/") ? 150 : 110 }}
        >
          {quip}
        </p>
      )}

      {/* the conversation */}
      {open && (
        <div
          role="dialog"
          aria-label="The ghost"
          className={`ghost-bubble pointer-events-auto fixed left-4 ${bubbleLift} w-[min(22rem,calc(100vw-2rem))] rounded-2xl rounded-bl-sm border border-bone/15 bg-[#121A15]/95 p-4 shadow-2xl backdrop-blur`}
        >
          <div className="flex items-start justify-between gap-3">
            <p key={say} className="text-sm leading-relaxed text-bone" role="status">
              <Written text={say} pace={28} />
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
              className="-mr-1 -mt-1 shrink-0 rounded-md px-1.5 text-lg leading-none text-ash-400 transition-colors hover:text-bone"
            >
              ×
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => ask("where")} className="ghost-chip">Where am I?</button>
            <button type="button" onClick={() => ask("next")} className="ghost-chip">Where next?</button>
            <button type="button" onClick={() => ask("secret")} className="ghost-chip">Tell me a secret</button>
          </div>
          <Link
            href={next.href}
            onClick={() => setOpen(false)}
            className="mt-3 inline-block text-sm font-medium text-bone underline decoration-bone/40 underline-offset-4 hover:decoration-bone"
          >
            {next.label}
          </Link>
        </div>
      )}
    </div>
  );
}
