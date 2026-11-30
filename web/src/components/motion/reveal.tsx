"use client";

import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { useRef, type ReactNode } from "react";

gsap.registerPlugin(useGSAP);

/**
 * Fades and lifts every descendant marked data-reveal into place, one after
 * another. The hidden starting state lives in CSS (globals.css), so there is
 * no flash of visible content before the animation begins, and the content
 * stays visible without JavaScript or when reduced motion is requested.
 *
 *   <Reveal>
 *     <h1 data-reveal>…</h1>
 *     <Card data-reveal>…</Card>
 *   </Reveal>
 */
export function Reveal({
  children,
  className,
  stagger = 0.07,
}: {
  children: ReactNode;
  className?: string;
  stagger?: number;
}) {
  const scope = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const items = gsap.utils.toArray<HTMLElement>("[data-reveal]", scope.current);
      if (items.length === 0) return;

      const markDone = () =>
        items.forEach((el) => el.setAttribute("data-revealed", ""));

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.to(items, {
          opacity: 1,
          y: 0,
          duration: 0.55,
          ease: "power2.out",
          stagger,
          onComplete: () => {
            markDone();
            gsap.set(items, { clearProps: "opacity,transform" });
          },
        });
      });
      mm.add("(prefers-reduced-motion: reduce)", markDone);
    },
    { scope },
  );

  return (
    <div ref={scope} className={className}>
      {children}
    </div>
  );
}
