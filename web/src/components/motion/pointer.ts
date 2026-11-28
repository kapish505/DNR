"use client";

/**
 * One shared pointer tracker for everything on the page that "notices" the visitor:
 * pumpkins that watch you, bats that scatter, a heartbeat that quickens when you rush.
 * A single passive listener feeds a single animation frame; subscribers get the state
 * once per frame while the pointer is moving, and once more when it settles.
 */
export interface PointerState {
  x: number;
  y: number;
  /** smoothed speed in px per frame */
  speed: number;
  /** horizontal velocity, smoothed, px per frame (negative = moving left) */
  vx: number;
  /** ms since the pointer or page last moved */
  stillFor: number;
  /** false until the first move, and on touch screens */
  active: boolean;
}

type Listener = (s: PointerState) => void;

const state: PointerState = { x: -9999, y: -9999, speed: 0, vx: 0, stillFor: 0, active: false };
const listeners = new Set<Listener>();
let started = false;
let frame = 0;
let lastX = 0;
let lastY = 0;
let lastMove = 0;

function tick() {
  frame = 0;
  const dx = state.x - lastX;
  const dy = state.y - lastY;
  lastX = state.x;
  lastY = state.y;
  state.speed = state.speed * 0.8 + Math.hypot(dx, dy) * 0.2;
  state.vx = state.vx * 0.8 + dx * 0.2;
  state.stillFor = performance.now() - lastMove;
  listeners.forEach((fn) => fn(state));
  // keep easing speed back to zero after the pointer stops
  if (state.speed > 0.05) frame = requestAnimationFrame(tick);
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  if (window.matchMedia("(pointer: coarse)").matches) return;
  lastMove = performance.now();
  const onMove = (e: PointerEvent) => {
    state.x = e.clientX;
    state.y = e.clientY;
    state.active = true;
    lastMove = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
  };
  const onScroll = () => {
    lastMove = performance.now();
    if (!frame) frame = requestAnimationFrame(tick);
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
}

/** Subscribe to pointer updates; returns an unsubscribe function. */
export function onPointer(fn: Listener): () => void {
  start();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function pointer(): PointerState {
  start();
  state.stillFor = performance.now() - lastMove;
  return state;
}
