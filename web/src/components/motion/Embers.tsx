"use client";

import { useEffect, useRef } from "react";

interface EmbersProps {
  /** Spark origin as a fraction of the canvas (0 to 1). */
  origin?: { x: number; y: number };
  /** Sparks alive at once. */
  count?: number;
  /** Off when the candle is out. */
  active?: boolean;
  className?: string;
}

/**
 * Sparks that lift off a candle flame, drift on a little air and burn out.
 * One small canvas, paused off-screen and under reduced motion.
 */
export function Embers({ origin = { x: 0.5, y: 0.5 }, count = 26, active = true, className }: EmbersProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number };
    const spawn = (): Spark => ({
      x: origin.x * w + (Math.random() - 0.5) * 10,
      y: origin.y * h + (Math.random() - 0.5) * 6,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(0.35 + Math.random() * 0.7),
      life: 0,
      max: 120 + Math.random() * 160,
      r: 0.6 + Math.random() * 1.3,
    });
    const sparks: Spark[] = Array.from({ length: count }, () => {
      const s = spawn();
      s.life = Math.random() * s.max;
      return s;
    });

    let visible = true;
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);

    let t = 0;
    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (!visible) return;
      t += 1;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const s of sparks) {
        s.life += 1;
        if (s.life > s.max || s.y < -10) Object.assign(s, spawn());
        // a slow sideways sway, like air moving over a flame
        s.vx += Math.sin((t + s.max) * 0.02) * 0.004;
        s.x += s.vx;
        s.y += s.vy;
        const k = s.life / s.max;
        const alpha = Math.sin(Math.PI * k) * 0.85;
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 4);
        g.addColorStop(0, `rgba(255, 214, 150, ${alpha})`);
        g.addColorStop(0.4, `rgba(232, 163, 61, ${alpha * 0.6})`);
        g.addColorStop(1, "rgba(232, 163, 61, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    frame = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [origin.x, origin.y, count, active]);

  return <canvas ref={ref} aria-hidden="true" className={className} />;
}
