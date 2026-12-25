"use client";

import { memo } from "react";
import { cn } from "@/lib/utils";

/**
 * Live voice waveform. Driven entirely by the microphone level supplied by the
 * voice hook, so it reflects real input or settles flat when nothing is being
 * captured. Purely decorative — the speaker state is announced in text elsewhere.
 */

const BAR_COUNT = 32;

/** Bars taper towards the edges so the shape reads as a single voice. */
const SHAPE = Array.from({ length: BAR_COUNT }, (_, i) => {
  const t = i / (BAR_COUNT - 1);
  return 0.45 + 0.55 * Math.sin(t * Math.PI);
});

export const Waveform = memo(function Waveform({
  level,
  active,
  className,
}: {
  /** 0–1, from the microphone analyser. */
  level: number;
  /** True while the microphone is actually capturing. */
  active: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn("flex h-10 items-center justify-center gap-[3px]", className)}
      aria-hidden="true"
    >
      {SHAPE.map((shape, i) => {
        // A fixed per-bar offset keeps the bars from moving as one block.
        const offset = 0.55 + ((i * 37) % 45) / 100;
        const scale = active
          ? Math.max(0.08, Math.min(1, 0.1 + level * shape * 1.6 * offset))
          : 0.06;
        return (
          <span
            key={i}
            className="w-[3px] rounded-full bg-[var(--accent)]"
            style={{
              height: "100%",
              transform: `scaleY(${scale})`,
              transformOrigin: "center",
              transition: "transform 90ms linear",
              opacity: active ? 0.92 : 0.3,
            }}
          />
        );
      })}
    </div>
  );
});
