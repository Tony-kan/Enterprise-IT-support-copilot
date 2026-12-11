import { cn } from "@/lib/utils";

const HEIGHT = 160;

/**
 * Self-resolution by week as columns from a zero baseline. The last week is
 * full terracotta, earlier weeks the lighter tint; only the first and last
 * carry value labels. Bars stay at most 24px wide (dataviz mark spec). Hover
 * shows any week's value, and the table below lists them all, since the tint
 * is below 3:1 against white.
 */
export function WeeklyChart({ weeks }: { weeks: { week: string; value: number }[] }) {
  const first = weeks[0];
  const last = weeks.at(-1);
  if (!first || !last) return <p className="text-[15px] text-muted-foreground">No weekly figures yet.</p>;

  return (
    <div className="flex flex-col gap-3">
      <div
        role="img"
        aria-label={`Share of problems solved without a technician, by week: ${first.value}% in the week of ${first.week}, rising to ${last.value}% this week.`}
        className="flex flex-col gap-1.5"
      >
        <div className="flex items-end gap-0.5 border-b border-line" style={{ height: HEIGHT + 24 }}>
          {weeks.map((point, index) => {
            const isLast = index === weeks.length - 1;
            const labelled = index === 0 || isLast;
            return (
              <div key={point.week} className="group relative flex h-full flex-1 flex-col items-center justify-end">
                {labelled && (
                  <span className="mb-1 text-sm font-semibold text-ink tabular-nums">{point.value}%</span>
                )}
                {/* Hover readout: value first, then the week. */}
                <span
                  aria-hidden
                  className="pointer-events-none absolute -top-1 z-10 hidden rounded-md bg-ink px-2 py-1 text-center text-[13px] whitespace-nowrap text-white group-hover:block"
                >
                  <strong className="font-semibold">{point.value}%</strong> · {point.week}
                </span>
                <span
                  aria-hidden
                  className={cn(
                    "w-full max-w-6 rounded-t transition-opacity group-hover:opacity-80",
                    isLast ? "bg-terra" : "bg-terra-tint",
                  )}
                  style={{ height: (point.value / 100) * HEIGHT }}
                />
              </div>
            );
          })}
        </div>
        <div aria-hidden className="flex justify-between text-[13px] text-muted-foreground">
          <span>{first.week}</span>
          <span>{last.week}</span>
        </div>
      </div>

      <details className="text-[15px]">
        <summary className="min-h-9 w-fit cursor-pointer py-1.5 text-ink-3 underline underline-offset-[3px] hover:text-ink">
          Show as a table
        </summary>
        <table className="mt-1 w-full max-w-sm text-left">
          <caption className="sr-only">Self-resolution by week</caption>
          <thead className="text-sm text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 font-semibold">
                Week
              </th>
              <th scope="col" className="py-1 text-right font-semibold">
                Solved without a ticket
              </th>
            </tr>
          </thead>
          <tbody>
            {weeks.map((point) => (
              <tr key={point.week} className="border-t border-line-soft">
                <th scope="row" className="py-1 font-normal text-ink">
                  {point.week}
                </th>
                <td className="py-1 text-right text-ink tabular-nums">{point.value}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
