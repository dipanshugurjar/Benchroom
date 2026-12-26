"use client";

import { useEffect, useRef, type HTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Scroll-linked parallax.
 *
 * Drifts its children vertically as they pass through the viewport, giving the
 * page a sense of depth. Updates are batched into a single rAF per scroll frame
 * and the whole effect is skipped when the visitor prefers reduced motion.
 */

export interface ParallaxProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  /** Maximum drift in pixels from the top to the bottom of the viewport. */
  speed?: number;
}

export function Parallax({ children, speed = 28, className, style, ...rest }: ParallaxProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    // The element's centre in document coordinates, cached so the scroll
    // handler never has to read layout (getBoundingClientRect) per frame.
    let centre = 0;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      centre = rect.top + window.scrollY + rect.height / 2;
    };

    const update = () => {
      frame = 0;
      const viewport = window.innerHeight || 1;
      const viewportCentre = window.scrollY + viewport / 2;
      const progress = (centre - viewportCentre) / viewport;
      el.style.transform = `translate3d(0, ${(-progress * speed).toFixed(2)}px, 0)`;
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const remeasure = () => {
      measure();
      schedule();
    };

    measure();
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure);
    // Re-measure once fonts/images have settled so the offset stays exact.
    const timer = window.setTimeout(remeasure, 350);

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", remeasure);
      window.clearTimeout(timer);
      if (frame) window.cancelAnimationFrame(frame);
      el.style.transform = "";
    };
  }, [speed]);

  return (
    <div ref={ref} className={cn("will-change-transform", className)} style={style} {...rest}>
      {children}
    </div>
  );
}
