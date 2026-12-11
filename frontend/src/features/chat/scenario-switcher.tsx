"use client";

import { useSearchParams } from "next/navigation";

import { Segmented } from "@/components/common/segmented";
import type { Scenario, ScenarioId } from "@/types";

/** Shown in development builds, or anywhere with ?demo=1. */
export function showScenarioSwitcher(demoParam: string | null): boolean {
  return process.env.NODE_ENV !== "production" || demoParam === "1";
}

/** Prototype-only: pick which sample conversation to play. Choosing one restarts it. */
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
    <div className="flex flex-col gap-2 rounded-2xl border-2 border-dashed border-line-strong p-4">
      <span className="text-sm font-semibold text-muted-foreground">
        Prototype scenario
      </span>
      <Segmented
        label="Prototype scenario"
        options={scenarios.map((scenario) => ({ value: scenario.id, label: scenario.pill }))}
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
