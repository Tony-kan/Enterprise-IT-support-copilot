import { cn } from "@/lib/utils";

/**
 * One horizontal bar in a list: label, a percentage bar from a zero baseline,
 * and the value at the end. The value is always printed, so the bar's colour
 * never carries information alone.
 */
export function BarRow({
  label,
  value,
  emphasis = "default",
  className,
}: {
  label: string;
  /** 0–100 */
  value: number;
  /** "muted" draws the bar in the lighter tint, for a row the caption calls out. */
  emphasis?: "default" | "muted";
  className?: string;
}) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("grid grid-cols-[minmax(0,11rem)_1fr_3rem] items-center gap-3", className)}>
      <span className="text-[15px] text-ink">{label}</span>
      <span aria-hidden className="h-3 rounded-r bg-line-soft">
        <span
          className={cn("block h-full rounded-r", emphasis === "muted" ? "bg-terra-tint" : "bg-terra")}
          style={{ width: `${width}%` }}
        />
      </span>
      <span className="text-right text-[15px] font-semibold text-ink tabular-nums">{value}%</span>
    </div>
  );
}
