"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { onPointer } from "@/components/motion/pointer";
import { cn } from "@/lib/utils";

/**
 * A dead man's skeleton hung from a hook: a ragdoll built from Verlet points held together by
 * bone-length constraints. It sways on its own, recoils from a fast pointer, can be grabbed and
 * flung (mouse or touch), and can be shattered and snapped back together by lightning.
 * The drawing is plain SVG: each bone is drawn once at rest length and then only moved and
 * rotated every frame, so the per-frame cost is a transform per bone.
 *
 * Organs carry data-organ so a click can report which part of the creature was touched.
 */

export type OrganId = "brain" | "voice" | "scar" | "heart" | "skeleton" | "nerves" | "skin" | "hands";

type V = { x: number; y: number };

// ---------- the rest pose (viewBox 300 x 600) ----------
const HOOK: V = { x: 150, y: 6 };
const REST: V[] = [
  { x: 150, y: 46 }, // 0 crown of the skull
  { x: 150, y: 126 }, // 1 neck
  { x: 150, y: 196 }, // 2 chest
  { x: 150, y: 296 }, // 3 pelvis
  { x: 112, y: 146 }, // 4 left shoulder
  { x: 188, y: 146 }, // 5 right shoulder
  { x: 100, y: 226 }, // 6 left elbow
  { x: 200, y: 226 }, // 7 right elbow
  { x: 94, y: 300 }, // 8 left wrist
  { x: 206, y: 300 }, // 9 right wrist
  { x: 92, y: 334 }, // 10 left fingertips
  { x: 208, y: 334 }, // 11 right fingertips
  { x: 130, y: 306 }, // 12 left hip
  { x: 170, y: 306 }, // 13 right hip
  { x: 127, y: 416 }, // 14 left knee
  { x: 173, y: 416 }, // 15 right knee
  { x: 125, y: 516 }, // 16 left ankle
  { x: 175, y: 516 }, // 17 right ankle
  { x: 110, y: 534 }, // 18 left toes
  { x: 190, y: 534 }, // 19 right toes
];
const ROPE = 40;

// sticks: pairs of points held at their rest distance
const STICKS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [0, 2],
  [1, 4], [1, 5], [4, 5], [4, 2], [5, 2],
  [4, 6], [6, 8], [8, 10], [5, 7], [7, 9], [9, 11],
  [3, 12], [3, 13], [12, 13], [2, 12], [2, 13],
  [12, 14], [14, 16], [16, 18], [13, 15], [15, 17], [17, 19],
];

const dist = (a: V, b: V) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a: V, b: V) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

type Bone = { a: number; b: number; kind: "long" | "pair" | "thin" | "hand" | "foot"; organ?: OrganId };
const BONES: Bone[] = [
  { a: 1, b: 4, kind: "thin" },
  { a: 1, b: 5, kind: "thin" },
  { a: 4, b: 6, kind: "long" },
  { a: 5, b: 7, kind: "long" },
  { a: 6, b: 8, kind: "pair" },
  { a: 7, b: 9, kind: "pair" },
  { a: 8, b: 10, kind: "hand", organ: "hands" },
  { a: 9, b: 11, kind: "hand", organ: "hands" },
  { a: 12, b: 14, kind: "long" },
  { a: 13, b: 15, kind: "long" },
  { a: 14, b: 16, kind: "pair" },
  { a: 15, b: 17, kind: "pair" },
  { a: 16, b: 18, kind: "foot" },
  { a: 17, b: 19, kind: "foot" },
];

/* ---------- bone drawings, each laid along +x at its rest length ---------- */

function LongBone({ L, w = 7 }: { L: number; w?: number }) {
  const r = w * 0.95;
  return (
    <>
      <path
        className="bone"
        d={`M${r * 0.7} ${-w / 2}Q${L / 2} ${-w * 0.28} ${L - r * 0.7} ${-w / 2}L${L - r * 0.7} ${w / 2}Q${L / 2} ${w * 0.28} ${r * 0.7} ${w / 2}Z`}
      />
      <circle className="bone" cx="0" cy={-r * 0.45} r={r * 0.62} />
      <circle className="bone" cx="0" cy={r * 0.45} r={r * 0.62} />
      <circle className="bone" cx={L} cy={-r * 0.45} r={r * 0.62} />
      <circle className="bone" cx={L} cy={r * 0.45} r={r * 0.62} />
      <path className="marrow" d={`M${r} 0H${L - r}`} />
    </>
  );
}

function PairBone({ L }: { L: number }) {
  return (
    <>
      <g transform="translate(0 -2.6)">
        <LongBone L={L} w={4.2} />
      </g>
      <g transform="translate(0 2.6)">
        <LongBone L={L} w={3.6} />
      </g>
    </>
  );
}

function ThinBone({ L }: { L: number }) {
  return (
    <>
      <path className="bone" d={`M2 -2.2Q${L / 2} -4 ${L - 2} -2.2L${L - 2} 2.2Q${L / 2} 0.6 2 2.2Z`} />
      <path className="marrow" d={`M3 0H${L - 3}`} />
    </>
  );
}

/** Carpals, five metacarpals and splayed fingers, reaching along +x. */
function Hand({ L }: { L: number }) {
  const fingers = [-9, -4.5, 0, 4.5, 8];
  return (
    <>
      <ellipse className="bone" cx="4" cy="0" rx="5" ry="6" />
      {fingers.map((y, i) => (
        <g key={i}>
          <path className="bone" d={`M6 ${y * 0.5 - 1}L${L * 0.55} ${y - 1}L${L * 0.55} ${y + 1}L6 ${y * 0.5 + 1}Z`} />
          <path className="bone" d={`M${L * 0.58} ${y - 0.9}L${L * (i === 0 ? 0.8 : 1)} ${y * 1.15 - 0.6}L${L * (i === 0 ? 0.8 : 1)} ${y * 1.15 + 0.6}L${L * 0.58} ${y + 0.9}Z`} />
        </g>
      ))}
    </>
  );
}

function Foot({ L }: { L: number }) {
  return (
    <>
      <path className="bone" d={`M-3 -5C2 -7 6 -6 8 -3L${L} -3L${L + 2} 2L4 5C-2 5 -5 1 -3 -5Z`} />
      <path className="marrow" d={`M8 1L${L} 0`} />
    </>
  );
}

/* ---------- the skull, the cage, the spine and the pelvis ---------- */

function Skull({ eyesRef, jawRef }: { eyesRef: React.Ref<SVGGElement>; jawRef: React.Ref<SVGGElement> }) {
  return (
    <g data-organ="brain">
      <path
        className="bone skull"
        d="M-30 -58C-30 -84 -14 -94 0 -94S30 -84 30 -58C30 -46 26 -40 22 -36L20 -28H-20L-22 -36C-26 -40 -30 -46 -30 -58Z"
      />
      {/* the brain, glowing through the cranium when it is the organ in question */}
      <circle className="organ-glow brain-glow" cx="0" cy="-66" r="28" />
      {/* cracks */}
      <path className="crack" d="M-6 -93l4 9-5 6 6 7-3 6M20 -78l-7 5 2 6" />
      {/* eye sockets, deep and dark */}
      <ellipse className="socket" cx="-12" cy="-52" rx="8" ry="9" />
      <ellipse className="socket" cx="12" cy="-52" rx="8" ry="9" />
      {/* will-o'-wisp lights in the sockets: they look at you */}
      <g ref={eyesRef}>
        <circle cx="-12" cy="-51" r="9" fill="url(#skel-wisp)" opacity="0.35" />
        <circle cx="12" cy="-51" r="9" fill="url(#skel-wisp)" opacity="0.35" />
        <circle className="wisp" cx="-12" cy="-51" r="3.2" />
        <circle className="wisp" cx="12" cy="-51" r="3.2" />
      </g>
      <path className="socket" d="M0 -44l-4.5 9h9z" />
      {/* upper teeth */}
      <path className="bone" d="M-17 -30H17V-25H-17Z" />
      <path className="tooth-gaps" d="M-12 -30v5M-7 -30v5M-2 -30v5M3 -30v5M8 -30v5M13 -30v5" />
      {/* the jaw, hinged, chattering */}
      <g ref={jawRef} className="jaw" data-organ="voice">
        <path className="bone" d="M-21 -33C-22 -22 -14 -12 0 -11S22 -22 21 -33L17 -30C17 -22 10 -17 0 -17S-17 -22 -17 -30Z" />
        <path className="bone" d="M-15 -24H15V-20H-15Z" />
        <path className="tooth-gaps" d="M-10 -24v4M-5 -24v4M0 -24v4M5 -24v4M10 -24v4" />
      </g>
      {/* neck vertebrae and the voice box behind them */}
      <g data-organ="voice">
        <circle className="organ-glow voice-glow" cx="0" cy="-5" r="12" />
        <rect className="bone" x="-5" y="-11" width="10" height="4" rx="1.5" />
        <rect className="bone" x="-5" y="-6" width="10" height="4" rx="1.5" />
      </g>
    </g>
  );
}

/** Ribcage drawn from the neck down (+y is down the spine), with the heart inside. */
function Ribcage() {
  const ribs = [0, 1, 2, 3, 4, 5, 6];
  return (
    <g>
      {/* the shroud: what is left of the burial cloth, torn */}
      <path
        data-organ="skin"
        className="shroud"
        d="M-44 10C-30 2 -12 0 0 4S30 2 44 10L50 40 42 64 48 92 36 108 30 96 22 120 12 104 2 126-8 108-18 122-26 100-36 110-44 86-38 60-48 36Z"
      />
      <g data-organ="skeleton">
        <path className="bone" d="M-3 8H3L2 70H-2Z" />
        {ribs.map((k) => {
          const y = 14 + k * 9.5;
          const w = 36 - Math.abs(k - 2.5) * 3.2;
          return (
            <g key={k}>
              <path className="rib" d={`M-2 ${y}C${-w * 0.6} ${y - 6} ${-w} ${y + 2} ${-w * 0.9} ${y + 14}`} />
              <path className="rib" d={`M2 ${y}C${w * 0.6} ${y - 6} ${w} ${y + 2} ${w * 0.9} ${y + 14}`} />
            </g>
          );
        })}
      </g>
      {/* the heart, still beating inside the cage */}
      <g data-organ="heart">
        <circle className="organ-glow heart-glow" cx="-9" cy="36" r="18" />
        <path className="heart" d="M-9 48c-10-7-14-12-14-17 0-4 3-7 7-7 3 0 5 2 7 4 2-2 4-4 7-4 4 0 7 3 7 7 0 5-4 10-14 17z" />
      </g>
    </g>
  );
}

function Lumbar({ L }: { L: number }) {
  const n = 5;
  return (
    <g data-organ="nerves">
      <path className="nerve-line" d={`M0 0V${L}`} />
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} className="bone" x="-6" y={6 + (i * (L - 14)) / n} width="12" height={(L - 14) / n - 3} rx="2.5" />
      ))}
    </g>
  );
}

function Pelvis() {
  return (
    <g data-organ="skeleton">
      <path className="bone" d="M-30 -8C-26 -16 -12 -14 -6 -6L0 -2 6 -6C12 -14 26 -16 30 -8 32 2 22 14 10 16L0 12-10 16C-22 14-32 2-30-8Z" />
      <ellipse className="socket" cx="-13" cy="4" rx="4" ry="5" />
      <ellipse className="socket" cx="13" cy="4" rx="4" ry="5" />
    </g>
  );
}

/** A stitched strip of skin still sewn around the upper arm: the scar. */
function Scar({ L }: { L: number }) {
  return (
    <g data-organ="scar">
      <circle className="organ-glow scar-glow" cx={L * 0.5} cy="0" r="16" />
      <path className="scar" d={`M${L * 0.3} -8L${L * 0.72} -7L${L * 0.7} 8L${L * 0.32} 7Z`} />
      <path className="stitch" d={`M${L * 0.34} -10v4M${L * 0.44} -10v4M${L * 0.54} -10v4M${L * 0.64} -10v4M${L * 0.36} 6v4M${L * 0.46} 6v4M${L * 0.56} 6v4M${L * 0.66} 6v4`} />
    </g>
  );
}

interface MarionetteProps {
  active: OrganId;
  onPick: (id: OrganId) => void;
  /** increments to make lightning strike (a new organ woke) */
  strike: number;
  className?: string;
  children?: ReactNode;
}

export function Marionette({ active, onPick, strike, className = "" }: MarionetteProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const boneRefs = useRef<(SVGGElement | null)[]>([]);
  const skullRef = useRef<SVGGElement>(null);
  const cageRef = useRef<SVGGElement>(null);
  const lumbarRef = useRef<SVGGElement>(null);
  const pelvisRef = useRef<SVGGElement>(null);
  const ropeRef = useRef<SVGLineElement>(null);
  const eyesRef = useRef<SVGGElement>(null);
  const jawRef = useRef<SVGGElement>(null);
  const boltRef = useRef<SVGGElement>(null);
  const api = useRef<{ shatter: () => void } | null>(null);

  const lengths = useRef(BONES.map((b) => dist(REST[b.a], REST[b.b])));
  const lumbarLen = dist(REST[2], REST[3]);

  // lightning strikes the skull whenever a new organ wakes
  useEffect(() => {
    const g = boltRef.current;
    if (!g || strike === 0) return;
    g.animate(
      [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 0.1, offset: 0.2 }, { opacity: 0.9, offset: 0.3 }, { opacity: 0 }],
      { duration: 700 }
    );
  }, [strike]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const pos: V[] = REST.map((p) => ({ ...p }));
    const prev: V[] = REST.map((p) => ({ ...p }));
    const sticks = STICKS.map(([a, b]) => ({ a, b, len: dist(REST[a], REST[b]) }));
    let dragging = -1;
    let dragTarget: V = { x: 0, y: 0 };
    let mode: "hang" | "shatter" | "mend" = "hang";
    let modeUntil = 0;
    let modeFrames = 0;
    let frame = 0;
    let visible = true;
    let t = 0;
    let lastPtr: V | null = null;

    const toSvg = (cx: number, cy: number): V => {
      const m = svg.getScreenCTM();
      if (!m) return { x: cx, y: cy };
      const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
      return { x: p.x, y: p.y };
    };

    const place = (el: SVGGElement | null, o: V, deg: number) => {
      if (el) el.setAttribute("transform", `translate(${o.x.toFixed(2)} ${o.y.toFixed(2)}) rotate(${deg.toFixed(2)})`);
    };

    const draw = () => {
      BONES.forEach((b, i) => place(boneRefs.current[i], pos[b.a], angle(pos[b.a], pos[b.b])));
      place(skullRef.current, pos[1], angle(pos[1], pos[0]) + 90);
      place(cageRef.current, pos[1], angle(pos[1], pos[2]) - 90);
      place(lumbarRef.current, pos[2], angle(pos[2], pos[3]) - 90);
      place(pelvisRef.current, pos[3], angle(pos[12], pos[13]));
      const rope = ropeRef.current;
      if (rope) {
        const snapped = mode === "shatter";
        rope.setAttribute("x2", (snapped ? HOOK.x : pos[0].x).toFixed(2));
        rope.setAttribute("y2", (snapped ? HOOK.y + 30 : pos[0].y).toFixed(2));
      }
    };

    // sleep: once every bone has come to rest, the loop stops until something wakes it
    let maxV = 0;
    let lastMaxV = 1;
    let calm = 0;
    const step = () => {
      t += 1;
      maxV = 0;
      if (mode !== "hang") modeFrames += 1;
      if (mode !== "hang" && modeFrames > modeUntil) {
        modeFrames = 0;
        if (mode === "shatter") {
          mode = "mend";
          modeUntil = 70;
          boltRef.current?.animate(
            [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 0.15, offset: 0.16 }, { opacity: 1, offset: 0.26 }, { opacity: 0 }],
            { duration: 900 }
          );
        } else {
          mode = "hang";
          jawRef.current?.classList.remove("chatter");
        }
      }

      for (let i = 0; i < pos.length; i++) {
        const p = pos[i];
        const q = prev[i];
        // settling friction: once the swing is nearly spent, damp hard so it comes to rest and can sleep
        const damp = mode === "shatter" ? 0.995 : mode === "hang" && lastMaxV < 0.25 ? 0.8 : 0.975;
        let vx = (p.x - q.x) * damp;
        let vy = (p.y - q.y) * damp;
        q.x = p.x;
        q.y = p.y;
        vy += mode === "shatter" ? 0.45 : 0.32;
        p.x += vx;
        p.y += vy;
        if (mode === "mend") {
          // lightning pulls every bone back toward its place, harder as the strike goes on
          const k = 0.08 + (modeFrames / modeUntil) * 0.3;
          p.x += (REST[i].x - p.x) * k;
          p.y += (REST[i].y - p.y) * k;
        } else if (mode === "hang" && dragging !== i) {
          // a faint memory of how a body hangs, relative to where the neck is now,
          // so a flung skeleton settles into a natural pose rather than a tangle
          const ox = pos[1].x - REST[1].x;
          const oy = pos[1].y - REST[1].y;
          const kx = (REST[i].x + ox - p.x) * 0.006;
          const ky = (REST[i].y + oy - p.y) * 0.006;
          if (Math.abs(kx) + Math.abs(ky) > 0.01) {
            p.x += kx;
            p.y += ky;
          }
        }
        // the floor and the walls of the plate
        if (p.y > 592) {
          p.y = 592;
          q.y = p.y + (p.y - q.y) * 0.4;
          q.x = p.x - (p.x - q.x) * 0.7;
        }
        if (p.x < 6) p.x = 6;
        if (p.x > 294) p.x = 294;
      }

      if (dragging >= 0) {
        const p = pos[dragging];
        p.x += (dragTarget.x - p.x) * 0.5;
        p.y += (dragTarget.y - p.y) * 0.5;
      }

      if (mode !== "shatter") {
        for (let it = 0; it < 6; it++) {
          // the rope: the crown hangs from the hook
          const c = pos[0];
          const d = dist(c, HOOK);
          if (d > ROPE) {
            const k = (d - ROPE) / d;
            c.x -= (c.x - HOOK.x) * k;
            c.y -= (c.y - HOOK.y) * k;
          }
          for (const s of sticks) {
            const A = pos[s.a];
            const B = pos[s.b];
            const dx = B.x - A.x;
            const dy = B.y - A.y;
            const dd = Math.hypot(dx, dy) || 0.001;
            const diff = ((dd - s.len) / dd) * 0.5;
            const ax = dragging === s.a ? 0 : 1;
            const bx = dragging === s.b ? 0 : 1;
            A.x += dx * diff * ax * (bx ? 1 : 2);
            A.y += dy * diff * ax * (bx ? 1 : 2);
            B.x -= dx * diff * bx * (ax ? 1 : 2);
            B.y -= dy * diff * bx * (ax ? 1 : 2);
          }
        }
      }
      // how far did anything actually move this frame, once the bones were held together?
      for (let i = 0; i < pos.length; i++) {
        const sp = Math.abs(pos[i].x - prev[i].x) + Math.abs(pos[i].y - prev[i].y);
        if (sp > maxV) maxV = sp;
      }
      draw();
      lastMaxV = maxV;
      calm = mode === "hang" && dragging < 0 && maxV < 0.05 ? calm + 1 : 0;
    };

    const loop = () => {
      frame = 0;
      if (!visible) return;
      step();
      if (calm > 40) return; // settled: stop until woken
      frame = requestAnimationFrame(loop);
    };
    const wake = () => {
      calm = 0;
      lastMaxV = 1;
      if (!frame && visible && !still) frame = requestAnimationFrame(loop);
    };

    draw();
    if (still) return;

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    });
    io.observe(svg);

    // aware: the eye-lights follow the pointer, the bones recoil from a fast hand, the jaw chatters up close
    const offPointer = onPointer((s) => {
      if (!visible || !s.active) return;
      const box = svg.getBoundingClientRect();
      if (s.x < box.left - 160 || s.x > box.right + 160 || s.y < box.top - 160 || s.y > box.bottom + 160) {
        lastPtr = null;
        return;
      }
      const p = toSvg(s.x, s.y);
      const skull = pos[1];
      const head = { x: skull.x, y: skull.y - 55 };
      const dx = p.x - head.x;
      const dy = p.y - head.y;
      const d = Math.hypot(dx, dy) || 1;
      const a = (-(angle(pos[1], pos[0]) + 90) * Math.PI) / 180;
      const lx = (dx / d) * Math.cos(a) - (dy / d) * Math.sin(a);
      const ly = (dx / d) * Math.sin(a) + (dy / d) * Math.cos(a);
      eyesRef.current?.setAttribute("transform", `translate(${(lx * 3.2).toFixed(2)} ${(ly * 2.6).toFixed(2)})`);
      const jaw = jawRef.current;
      if (jaw && mode === "hang" && dragging < 0) jaw.classList.toggle("chatter", d < 95);

      if (lastPtr && mode === "hang" && dragging < 0) {
        const mvx = p.x - lastPtr.x;
        const mvy = p.y - lastPtr.y;
        if (Math.hypot(mvx, mvy) > 3) {
          for (let i = 0; i < pos.length; i++) {
            const q = dist(pos[i], p);
            if (q < 70) {
              const f = (1 - q / 70) * 0.35;
              prev[i].x -= mvx * f;
              prev[i].y -= mvy * f;
              wake();
            }
          }
        }
      }
      lastPtr = p;
    });

    let downAt: V | null = null;
    let moved = false;
    const onDown = (e: PointerEvent) => {
      const p = toSvg(e.clientX, e.clientY);
      downAt = { x: e.clientX, y: e.clientY };
      moved = false;
      let best = -1;
      let bestD = 26;
      pos.forEach((q, i) => {
        const d = dist(q, p);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best >= 0 && mode === "hang") {
        dragging = best;
        dragTarget = p;
        wake();
        svg.setPointerCapture(e.pointerId);
        jawRef.current?.classList.add("chatter");
      }
    };
    const onMove = (e: PointerEvent) => {
      if (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) moved = true;
      if (dragging >= 0) dragTarget = toSvg(e.clientX, e.clientY);
    };
    const onUp = (e: PointerEvent) => {
      const wasDragging = dragging >= 0;
      dragging = -1;
      jawRef.current?.classList.remove("chatter");
      if (!moved) {
        // a tap on a part says which organ it is
        const organ = (e.target as Element | null)?.closest?.("[data-organ]")?.getAttribute("data-organ") as OrganId | null;
        if (organ) onPick(organ);
        // and rattles the bones
        pos.forEach((_, i) => {
          prev[i].x += (Math.random() - 0.5) * 3;
          prev[i].y += (Math.random() - 0.5) * 2;
        });
        wake();
      } else if (wasDragging) {
        // flung: keep the throw
      }
      downAt = null;
    };
    const shatter = () => {
      if (mode !== "hang") return;
      mode = "shatter";
      modeFrames = 0;
      window.dispatchEvent(new Event("dnr:shatter"));
      modeUntil = 90;
      jawRef.current?.classList.add("chatter");
      pos.forEach((p, i) => {
        prev[i].x = p.x - (Math.random() - 0.5) * 18;
        prev[i].y = p.y - (Math.random() * 14 + 4);
      });
      wake();
    };
    api.current = { shatter };
    svg.addEventListener("pointerdown", onDown);
    svg.addEventListener("pointermove", onMove);
    svg.addEventListener("pointerup", onUp);
    svg.addEventListener("dblclick", shatter);
    wake();

    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      offPointer();
      svg.removeEventListener("pointerdown", onDown);
      svg.removeEventListener("pointermove", onMove);
      svg.removeEventListener("pointerup", onUp);
      svg.removeEventListener("dblclick", shatter);
    };
  }, [onPick]);

  const shatterNow = useCallback(() => api.current?.shatter(), []);

  return (
    <div className={cn("skel-plate relative", className)}>
      <svg
        ref={svgRef}
        viewBox="0 0 300 600"
        className={cn("skel skel-sway h-full w-full touch-pan-y select-none", `show-${active}`)}
        role="img"
        aria-label="A skeleton hung from a hook. Drag its bones, tap an organ, double-click to shatter it."
      >
        <defs>
          <linearGradient id="skel-bone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E9E4CF" />
            <stop offset="100%" stopColor="#A9A68F" />
          </linearGradient>
          <radialGradient id="skel-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFD08A" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#E8A33D" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="skel-wisp" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#F4FFE0" />
            <stop offset="40%" stopColor="#9BE37A" />
            <stop offset="100%" stopColor="#3F8F3A" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* the gallows hook and its rope */}
        <path d="M150 0v6M138 6h24" stroke="#5B6658" strokeWidth="3" strokeLinecap="round" />
        <line ref={ropeRef} x1={HOOK.x} y1={HOOK.y} x2={REST[0].x} y2={REST[0].y} className="rope" />

        {/* bones of the limbs */}
        {BONES.map((b, i) => {
          const L = lengths.current[i];
          return (
            <g
              key={i}
              ref={(el) => {
                boneRefs.current[i] = el;
              }}
              data-organ={b.organ ?? "skeleton"}
            >
              {b.kind === "long" && <LongBone L={L} />}
              {b.kind === "pair" && <PairBone L={L} />}
              {b.kind === "thin" && <ThinBone L={L} />}
              {b.kind === "hand" && (
                <>
                  <circle className="organ-glow hands-glow" cx={L * 0.5} cy="0" r="18" />
                  <Hand L={L} />
                </>
              )}
              {b.kind === "foot" && <Foot L={L} />}
              {b.kind !== "hand" && b.kind !== "foot" && <path className="nerve-line" d={`M0 0H${L}`} />}
              {i === 3 && <Scar L={L} />}
            </g>
          );
        })}

        <g ref={lumbarRef}>
          <Lumbar L={lumbarLen} />
        </g>
        <g ref={pelvisRef}>
          <Pelvis />
        </g>
        <g ref={cageRef}>
          <Ribcage />
        </g>
        <g ref={skullRef}>
          <Skull eyesRef={eyesRef} jawRef={jawRef} />
        </g>

        {/* lightning down to the skull */}
        <g ref={boltRef} className="skel-bolt" opacity="0" pointerEvents="none">
          <path d="M40 0l26 52-14 6 60 52" />
          <path d="M262 0l-24 50 14 8-60 52" />
        </g>
      </svg>

      <button type="button" onClick={shatterNow} className="skel-shatter">
        Shatter it
      </button>
    </div>
  );
}
