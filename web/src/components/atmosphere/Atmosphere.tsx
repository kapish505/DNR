"use client";

import { useEffect, useRef } from "react";

/** A small bat silhouette for the flock that crosses the sky now and then. */
function SkyBat({ className = "", style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 40 16" className={className} style={style} aria-hidden="true">
      <path
        className="sky-bat-wings"
        d="M20 6c1-2 2-3 2-3l.5 2.4c3-.8 6 .6 8 3 2.2-1.6 5-2 7.5-1.5-1.8 1.3-2.8 3.4-3 5.6-2-1-4.4-1-6.4 0-.5-1.8-2.4-2.8-4.3-2.5-1.3.3-2 1.3-2.4 2.6h-3.8c-.4-1.3-1.1-2.3-2.4-2.6-1.9-.3-3.8.7-4.3 2.5-2-1-4.4-1-6.4 0-.2-2.2-1.2-4.3-3-5.6 2.5-.5 5.3-.1 7.5 1.5 2-2.4 5-3.8 8-3L18 3s1 1 2 3z"
        fill="#05080A"
      />
    </svg>
  );
}

/**
 * The churchyard behind every page, fixed to the window:
 *  - a moon behind slowly passing cloud, and a cold wash of moonlight
 *  - distant lightning that flickers once in a long while
 *  - a far-off cemetery: hills, headstones, crosses, a mausoleum, bare trees, an iron fence
 *    (it rises a little as you scroll, for depth)
 *  - two banks of ground fog drifting at different speeds
 *  - a few bats crossing the sky now and then
 * Everything stays dim so text reads over it. Never intercepts input; still under reduced motion.
 */
export function Atmosphere() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const write = () => {
      frame = 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      el.style.setProperty("--depth", (window.scrollY / max).toFixed(4));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(write);
    };
    write();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <div ref={ref} aria-hidden="true" className="atmos pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* moonlight and the moon */}
      <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_82%_8%,rgba(200,220,200,0.07),transparent_70%)]" />
      <div className="atmos-moon absolute right-[9%] top-[7%] h-[11vmin] w-[11vmin] rounded-full" />
      <div className="atmos-cloud absolute right-[2%] top-[9%] h-[6vmin] w-[34vmin]" />
      <div className="atmos-cloud atmos-cloud-2 absolute right-[14%] top-[5%] h-[4vmin] w-[26vmin]" />

      {/* distant lightning, once in a long while */}
      <div className="atmos-lightning absolute inset-0" />

      {/* bats crossing the sky */}
      <div className="atmos-flock absolute left-0 top-[16%] h-16 w-40">
        <SkyBat className="absolute left-0 top-2 h-4 w-10" />
        <SkyBat className="absolute left-12 top-0 h-3 w-8" style={{ animationDelay: "-0.12s" }} />
        <SkyBat className="absolute left-7 top-9 h-3.5 w-9" style={{ animationDelay: "-0.05s" }} />
      </div>

      {/* the far cemetery */}
      <svg
        viewBox="0 0 1600 300"
        preserveAspectRatio="xMidYMax slice"
        className="atmos-ground absolute inset-x-0 bottom-0 h-[34vh] w-full"
      >
        <defs>
          <linearGradient id="atmos-hill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#141F18" />
            <stop offset="100%" stopColor="#0A0F0C" />
          </linearGradient>
        </defs>
        {/* far hill line */}
        <path d="M0 210c160-30 330-44 520-30s380 34 560 18 330-34 520-26v128H0z" fill="#101913" />
        {/* bare trees */}
        <g stroke="#17221B" strokeLinecap="round" fill="none">
          <path d="M210 205c3-46 0-86-12-120" strokeWidth="9" />
          <path d="M203 130c-26-16-42-34-54-62M206 110c22-20 32-40 38-66M200 96c-6-20-6-34 0-50M160 88c-12-6-20-12-26-24M240 66c12-8 18-16 22-28" strokeWidth="3.5" />
          <path d="M1390 200c-2-40 4-70 18-98" strokeWidth="8" />
          <path d="M1400 140c24-12 38-28 46-52M1404 120c-18-16-26-34-28-56M1440 92c10-4 18-10 24-20M1378 66c-10-6-16-14-18-24" strokeWidth="3" />
        </g>
        {/* mausoleum */}
        <g fill="#18241C">
          <path d="M1040 200v-62h86v62z" />
          <path d="M1032 140l51-30 51 30z" />
          <path d="M1070 200v-36a13 13 0 0 1 26 0v36z" fill="#0A0F0C" />
        </g>
        {/* headstones and crosses */}
        <g fill="#1A271F">
          <path d="M90 214v-34a14 14 0 0 1 28 0v34z" />
          <path d="M330 212v-26h24v26z" />
          <path d="M440 210v-40a17 17 0 0 1 34 0v40z" />
          <path d="M612 206v-56h10v56zM600 166h34v9h-34z" />
          <path d="M760 208v-30a12 12 0 0 1 24 0v30z" />
          <path d="M880 206v-24h22v24z" />
          <path d="M1210 206v-36a15 15 0 0 1 30 0v36z" />
          <path d="M1302 204v-48h9v48zM1292 170h29v8h-29z" />
          <path d="M1500 208v-30a13 13 0 0 1 26 0v30z" />
        </g>
        <path d="M0 236c200-22 420-28 640-16s440 26 640 12 240-14 320-12v80H0z" fill="url(#atmos-hill)" />
        {/* iron fence along the front */}
        <g stroke="#1A261E" strokeWidth="3" strokeLinecap="round">
          <path d="M0 262h1600" strokeWidth="4" />
          <path d="M0 280h1600" strokeWidth="3" />
          {Array.from({ length: 54 }, (_, i) => (
            <path key={i} d={`M${i * 30 + 10} 292V250l-4-6 4-6 4 6-4 6`} fill="#1A261E" />
          ))}
        </g>
      </svg>

      {/* ground fog */}
      <div className="atmos-fog absolute inset-x-[-30%] bottom-[-4vh] h-[30vh]" />
      <div className="atmos-fog atmos-fog-2 absolute inset-x-[-30%] bottom-[6vh] h-[22vh]" />

      {/* the dark at the edges of the candle's reach */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.6)_100%)]" />
    </div>
  );
}
