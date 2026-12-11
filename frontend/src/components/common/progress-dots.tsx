import { cn } from "@/lib/utils";

/** N short bars: done in green, the current one in terracotta, the rest grey. Decorative. */
export function ProgressDots({
  total,
  current,
  className,
}: {
  total: number;
  /** Zero-based index of the current step. */
  current: number;
  className?: string;
}) {
  return (
    <span aria-hidden className={cn("flex gap-1.5", className)}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={cn(
            "h-1.5 w-[22px] rounded-full",
            index < current ? "bg-ok" : index === current ? "bg-terra" : "bg-line",
          )}
        />
      ))}
    </span>
  );
}
