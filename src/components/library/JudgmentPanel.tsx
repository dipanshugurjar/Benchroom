"use client";

import { useState } from "react";
import { Card, Notice } from "@/components/ui/primitives";
import { Switch } from "@/components/ui/form";
import { IconShield } from "@/components/ui/Icons";

/**
 * The judgment, with a control that hides it so a student can attempt the case
 * independently. During a scored session the engine withholds this material
 * regardless of this reading preference.
 */
export function JudgmentPanel({
  holding,
  reasoning,
  outcome,
  significance,
  defaultHidden,
}: {
  holding: string;
  reasoning: string[];
  outcome: string;
  significance: string;
  defaultHidden: boolean;
}) {
  const [hidden, setHidden] = useState(defaultHidden);

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 className="text-[1.1rem] font-semibold tracking-[-0.02em] text-primary">
            Judgment and reasoning
          </h2>
          <p className="text-[0.8rem] text-tertiary">
            The decision, the reasoning behind it and why it matters.
          </p>
        </div>
        <div className="sm:w-64 sm:shrink-0">
          <Switch
            id="hide-judgment"
            checked={hidden}
            onChange={setHidden}
            label="Hide while I practise"
            description="Attempt the case from the facts before reading the decision."
          />
        </div>
      </div>

      {hidden ? (
        <Notice tone="neutral" icon={<IconShield className="size-4" />} title="Judgment hidden">
          The decision, reasoning and outcome are hidden so you can argue the case independently.
          Turn the control off whenever you want to read them.
        </Notice>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h3 className="text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
              Held
            </h3>
            <p className="text-pretty text-[0.95rem] leading-relaxed text-primary">{holding}</p>
          </div>

          <div className="flex flex-col gap-2">
            <h3 className="text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
              Reasoning
            </h3>
            <ul className="flex flex-col gap-2.5">
              {reasoning.map((point, index) => (
                <li key={index} className="flex gap-3 text-[0.9rem] leading-relaxed text-secondary">
                  <span className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-[var(--hairline-strong)]" />
                  {point}
                </li>
              ))}
            </ul>
          </div>

          <div className="grid gap-5 border-t border-hairline pt-5 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <h3 className="text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
                Outcome
              </h3>
              <p className="text-[0.88rem] leading-relaxed text-secondary">{outcome}</p>
            </div>
            <div className="flex flex-col gap-2">
              <h3 className="text-[0.72rem] font-semibold uppercase tracking-[0.13em] text-tertiary">
                Significance
              </h3>
              <p className="text-[0.88rem] leading-relaxed text-secondary">{significance}</p>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
