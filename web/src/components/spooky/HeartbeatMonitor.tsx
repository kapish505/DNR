"use client";

import { useEffect, useRef } from "react";
import { onPointer } from "@/components/motion/pointer";

/** One heartbeat as a height (-1 to 1) over its phase (0 to 1): P wave, QRS spike, T wave. */
function beatShape(t: number): number {
  const g = (c: number, w: number, a: number) => a * Math.exp(-((t - c) * (t - c)) / (2 * w * w));
  return g(0.12, 0.025, 0.12) + g(0.2, 0.006, -0.18) + g(0.225, 0.008, 1) + g(0.25, 0.007, -0.32) + g(0.42, 0.045, 0.22);
}

/**
 * The hero's heartbeat, drawn like a phosphor monitor: a bright head sweeps left to right,
 * leaving a trace that fades behind it. The rate is aware of the visitor: it rises when the
 * pointer moves fast and settles back to rest when they are still. Every beat fires a
 * "dnr:beat" event on window so the candlelight can pulse with it.
 */
export function HeartbeatMonitor({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bpmRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    };
    resize();

    const base = () => h * 0.62;
    const amp = () => h * 0.5;

    if (still) {
      // a calm, static trace
      ctx.strokeStyle = "rgba(232,163,61,0.55)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) {
        const y = base() - beatShape((x / 220) % 1) * amp();
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      return;
    }

    let bpm = 60;
    let target = 60;
    let phase = 0;
    let x = 0;
    let lastY = base();
    let last = performance.now();
    let frame = 0;
    let visible = true;
    const speed = 260; // px per second across the screen

    const offPointer = onPointer((s) => {
      target = Math.min(112, 60 + s.speed * 2.2);
    });

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !frame) {
        last = performance.now();
        frame = requestAnimationFrame(draw);
      }
    });
    io.observe(canvas);

    function draw(now: number) {
      frame = 0;
      if (!visible || !ctx) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // the pulse eases toward the visitor-driven target, then back to rest
      target += (60 - target) * 0.01;
      bpm += (target - bpm) * 0.04;

      // phosphor: everything already drawn fades a little each frame
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,0.035)";
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";

      const steps = 4;
      for (let k = 0; k < steps; k++) {
        const prevPhase = phase;
        phase += (dt / steps) * (bpm / 60);
        if (phase >= 1) {
          phase -= 1;
          window.dispatchEvent(new CustomEvent("dnr:beat", { detail: { bpm } }));
          if (bpmRef.current) bpmRef.current.textContent = `${Math.round(bpm)} bpm`;
        }
        const nx = x + (speed * dt) / steps;
        const ny = base() - beatShape(phase) * amp();
        if (nx > w) {
          // wrap: clear a gap ahead of the head, start again at the left
          x = 0;
          lastY = ny;
          continue;
        }
        // the trace, then a soft glow over the newest stretch
        ctx.strokeStyle = "rgba(240,176,80,0.95)";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x, lastY);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        ctx.strokeStyle = "rgba(240,176,80,0.18)";
        ctx.lineWidth = 7;
        ctx.stroke();
        x = nx;
        lastY = ny;
        void prevPhase;
      }
      // erase just ahead of the head so the sweep reads like a monitor
      ctx.clearRect(x + 2, 0, 26, h);
      // the bright head
      const g = ctx.createRadialGradient(x, lastY, 0, x, lastY, 10);
      g.addColorStop(0, "rgba(255,236,190,0.95)");
      g.addColorStop(1, "rgba(255,190,90,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, lastY, 10, 0, Math.PI * 2);
      ctx.fill();

      frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(frame);
      offPointer();
      io.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className={`pointer-events-none ${className}`} aria-hidden="true">
      <canvas ref={canvasRef} className="h-full w-full" />
      <span
        ref={bpmRef}
        className="absolute left-4 top-0 font-mono text-[11px] tracking-wide text-amber/70 sm:left-8"
      >
        60 bpm
      </span>
    </div>
  );
}
