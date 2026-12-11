import type { ReactNode } from "react";

import { PageHeader } from "@/components/common/page-header";
import { Pill } from "@/components/common/pill";
import type { AppArea } from "@/lib/navigation";

/** Placeholder for an area of the product that is specified but not built. */
export function PlannedArea({ area, children }: { area: AppArea; children?: ReactNode }) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {area.title}
            <Pill>Planned</Pill>
          </span>
        }
        subtitle={area.summary}
      />

      <section
        aria-labelledby="planned-heading"
        className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-6"
      >
        <h2 id="planned-heading" className="text-xl font-bold text-ink">
          Not built yet
        </h2>
        <p className="text-[15px] text-muted-foreground">
          Specified in PROJECT_OVERVIEW.md {area.specification}. Nothing on this page works yet.
        </p>
        <ul className="list-disc space-y-1.5 pl-5 text-[15px] text-ink-2">
          {area.planned.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>

      {children}
    </div>
  );
}
