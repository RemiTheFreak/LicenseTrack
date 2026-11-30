"use client";

import Lenis from "lenis";
import gsap from "gsap";
import { useEffect, type ReactNode } from "react";

let current: Lenis | null = null;

/** The running smooth-scroll instance, or null (reduced motion / not started). */
export function getLenis() {
  return current;
}

/**
 * Smooth (eased) page scrolling, driven by GSAP's ticker so it stays in step
 * with the GSAP animations.
 *
 * Safeguards:
 *  - switched OFF for visitors who prefer reduced motion (and reacts live if
 *    they change that setting);
 *  - touch screens keep their native momentum scrolling (Lenis default);
 *  - anything that scrolls on its own (tables, menus, the mobile drawer)
 *    carries data-lenis-prevent so wheel events scroll that element instead.
 */
export function LenisProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    const start = () => {
      if (lenis) return;
      const instance = new Lenis({ lerp: 0.11, smoothWheel: true });
      lenis = instance;
      current = instance;
      tick = (time) => instance.raf(time * 1000);
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    };

    const stop = () => {
      if (tick) gsap.ticker.remove(tick);
      lenis?.destroy();
      lenis = null;
      current = null;
      tick = null;
    };

    const sync = () => (reduced.matches ? stop() : start());
    sync();
    reduced.addEventListener("change", sync);

    return () => {
      reduced.removeEventListener("change", sync);
      stop();
    };
  }, []);

  return children;
}
