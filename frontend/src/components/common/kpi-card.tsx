import { cn } from "@/lib/utils";

/** A headline number with its label and, optionally, how it moved. */
export function KpiCard({
  label,
  value,
  delta,
  tone = "default",
  className,
}: {
  label: string;
  value: string;
  delta?: string;
  /** "warn" marks a number that needs someone's attention. */
  tone?: "default" | "warn";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-2xl border p-4",
        tone === "warn" ? "border-warn-border bg-warn-soft" : "border-line bg-surface",
        className,
      )}
    >
      <span className={cn("text-sm", tone === "warn" ? "font-semibold text-warn-ink" : "text-muted-foreground")}>
        {label}
      </span>
      <span className="text-[28px] leading-[1.15] font-bold text-ink">{value}</span>
      {delta && <span className="text-sm font-semibold text-ok-ink">{delta}</span>}
    </div>
  );
}
