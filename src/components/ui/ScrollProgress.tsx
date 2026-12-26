"use client";

import { useEffect, useRef } from "react";

/**
 * A hairline reading-progress bar pinned to the top of the viewport. It fills
 * with the page's scroll position, and — like the rest of the motion on the
 * site — is purely decorative.
 *
 * The bar is written to straight through the DOM inside a single rAF per
 * frame, so scrolling never triggers a React re-render.
 */
export function ScrollProgress() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    let frame = 0;
    let max = 0;

    const measure = () => {
      const doc = document.documentElement;
      max = doc.scrollHeight - doc.clientHeight;
    };

    const update = () => {
      frame = 0;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = `scaleX(${p})`;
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
    // Re-measure once late images/fonts have settled.
    const timer = window.setTimeout(remeasure, 400);

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", remeasure);
      window.clearTimeout(timer);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px]" aria-hidden="true">
      <div
        ref={barRef}
        className="h-full origin-left bg-[linear-gradient(90deg,color-mix(in_oklab,var(--accent)_45%,transparent),var(--accent))]"
        style={{ transform: "scaleX(0)" }}
      />
    </div>
  );
}
