import type { Scenario } from "@/types";

/**
 * "How Copilot worked this out": what Copilot understood, the sources it used and
 * the limit it works within. Confidence is not shown to employees (§11.3).
 */
export function ChatDetails({ scenario }: { scenario: Scenario }) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 text-[15px]">
      <p className="text-ink-2">
        Understood as {scenario.category} · {scenario.priority}
      </p>
      <ul aria-label="Sources" className="flex flex-col gap-1.5">
        {scenario.sources.map((source) => (
          <li key={source.id} className="flex flex-wrap gap-x-2">
            <span className="font-mono text-sm font-semibold text-terra-text">{source.id}</span>
            <span className="text-ink-2">{source.title}</span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{scenario.guard}</p>
    </div>
  );
}
