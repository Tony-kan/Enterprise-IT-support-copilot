import { cn } from "@/lib/utils";

/** A headline number with no card: a hairline on the left, the label, the value and how it moved. */
export function KpiStat({
  label,
  value,
  delta,
  className,
}: {
  label: string;
  value: string;
  delta?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1 border-l-2 border-line pl-4", className)}>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-[32px] leading-[1.1] font-bold text-ink tabular-nums">{value}</span>
      {delta && <span className="text-sm font-semibold text-ok-ink">{delta}</span>}
    </div>
  );
}
