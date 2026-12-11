"use client";

import { useSearchParams } from "next/navigation";

import { cn } from "@/lib/utils";
import type { Scenario, ScenarioId } from "@/types";

/** Shown in development builds, or anywhere with ?demo=1. */
export function showScenarioSwitcher(demoParam: string | null): boolean {
  return process.env.NODE_ENV !== "production" || demoParam === "1";
}

/** Prototype-only, and quiet: pick which sample conversation to play. Choosing one restarts it. */
export function ScenarioSwitcher({
  scenarios,
  value,
  onChange,
}: {
  scenarios: Scenario[];
  value: ScenarioId;
  onChange: (id: ScenarioId) => void;
}) {
  const params = useSearchParams();
  if (!showScenarioSwitcher(params.get("demo"))) return null;
  return (
    <div role="group" aria-labelledby="demo-label" className="flex flex-wrap items-center gap-1">
      <span id="demo-label" className="mr-1 text-[13px] text-muted-foreground">
        Demo
      </span>
      {scenarios.map((scenario) => {
        const pressed = scenario.id === value;
        return (
          <button
            key={scenario.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(scenario.id)}
            className={cn(
              "min-h-8 rounded-lg px-2.5 text-sm text-ink-3 hover:bg-muted",
              pressed && "bg-[#e5dcd0] font-semibold text-ink hover:bg-[#e5dcd0]",
            )}
          >
            {scenario.demoLabel}
          </button>
        );
      })}
    </div>
  );
}
