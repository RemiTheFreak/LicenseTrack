"use client";

import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useRef } from "react";

gsap.registerPlugin(useGSAP);

const format = new Intl.NumberFormat("en-NG");

/**
 * A whole number that counts up from 0 when it appears. The real value is
 * always in the HTML (and read out by screen readers); the animation only
 * changes what sighted users briefly see, and is skipped for reduced motion.
 */
export function CountUp({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const visible = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const el = visible.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const state = { n: 0 };
        el.textContent = format.format(0);
        gsap.to(state, {
          n: value,
          duration: 1.1,
          delay: 0.2,
          ease: "power2.out",
          onUpdate: () => {
            el.textContent = format.format(Math.round(state.n));
          },
          onComplete: () => {
            el.textContent = format.format(value);
          },
        });
      });
    },
    { dependencies: [value] },
  );

  return (
    <span className={`tabular-nums ${className ?? ""}`}>
      <span className="sr-only">{format.format(value)}</span>
      <span ref={visible} aria-hidden="true">
        {format.format(value)}
      </span>
    </span>
  );
}
