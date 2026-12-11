import { cn } from "@/lib/utils";

/**
 * One bar in a list: label and value on a line, the bar below it at full
 * width from a zero baseline. The value is always printed, so the bar never
 * carries the number alone.
 */
export function BarRow({ label, value, className }: { label: string; /** 0–100 */ value: number; className?: string }) {
  const width = Math.max(0, Math.min(100, value));
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[15px] text-ink">{label}</span>
        <span className="text-[15px] font-semibold text-ink tabular-nums">{value}%</span>
      </div>
      <span aria-hidden className="h-1.5 rounded-r-[3px] bg-line-soft">
        <span className="block h-full rounded-r-[3px] bg-terra" style={{ width: `${width}%` }} />
      </span>
    </div>
  );
}
