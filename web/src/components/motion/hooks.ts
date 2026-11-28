"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

/** True when the visitor asked the OS for less motion. Every animation checks this. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * How far an element has travelled through the viewport, 0 to 1.
 * 0: its top has just reached the bottom of the screen. 1: its bottom has left the top.
 * Pass `pinned` for a tall section with a sticky child: then 0 is "top reached the top"
 * and 1 is "bottom reached the bottom", which is the range a pinned scene plays across.
 */
export function useScrollProgress<T extends HTMLElement>(
  ref: RefObject<T>,
  { pinned = false }: { pinned?: boolean } = {}
): number {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = pinned
        ? -r.top / Math.max(1, r.height - vh)
        : (vh - r.top) / (vh + r.height);
      setProgress(Math.min(1, Math.max(0, p)));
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
  }, [ref, pinned]);
  return progress;
}

/** Becomes true once the element is in view, and stays true. */
export function useInView<T extends HTMLElement>(threshold = 0.25): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold, seen]);
  return [ref, seen];
}

/**
 * A light that eases toward the pointer while it is over `ref`, and drifts back to
 * `home` (a point inside the element, in px) when the pointer leaves. Writes
 * --lx / --ly onto the element so CSS masks and gradients can follow it without re-rendering.
 */
export function usePointerLight<T extends HTMLElement>(
  ref: RefObject<T>,
  home: () => { x: number; y: number },
  enabled: boolean
) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = home();
    let x = start.x;
    let y = start.y;
    let tx = x;
    let ty = y;
    let over = false;
    let frame = 0;
    const write = () => {
      el.style.setProperty("--lx", `${x}px`);
      el.style.setProperty("--ly", `${y}px`);
    };
    write();
    if (!enabled) return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const tick = () => {
      if (!over) {
        const h = home();
        tx = h.x;
        ty = h.y;
      }
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      write();
      frame = requestAnimationFrame(tick);
    };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      tx = e.clientX - r.left;
      ty = e.clientY - r.top;
      over = true;
    };
    const onLeave = () => {
      over = false;
    };
    if (!coarse) {
      el.addEventListener("pointermove", onMove);
      el.addEventListener("pointerleave", onLeave);
    }
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [ref, home, enabled]);
}
