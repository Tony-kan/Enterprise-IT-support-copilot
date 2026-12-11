"use client";

import { cn } from "@/lib/utils";

export type SegmentedOption<T extends string> = { value: T; label: string };

/** A group of toggle buttons where one is pressed. Each button reports `aria-pressed`. */
export function Segmented<T extends string>({
  label,
  labelledBy,
  options,
  value,
  onChange,
  tone = "terra",
  size = "touch",
  className,
}: {
  /** Names the group for assistive technology. Ignored when `labelledBy` is given. */
  label?: string;
  /** Id of a visible element that names the group. */
  labelledBy?: string;
  options: SegmentedOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** "ink" fills the pressed button with ink: for choices inside a form. */
  tone?: "terra" | "ink";
  /** "compact" is 36px tall: for a range control beside a heading. */
  size?: "touch" | "compact";
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={labelledBy ? undefined : label}
      aria-labelledby={labelledBy}
      className={cn("flex flex-wrap gap-2", className)}>
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(option.value)}
            className={cn(
              "rounded-full border text-[15px] transition-colors",
              size === "touch" ? "min-h-11 px-4" : "min-h-9 px-3.5",
              pressed
                ? tone === "ink"
                  ? "border-ink bg-ink font-semibold text-white"
                  : "border-terra bg-terra-soft font-semibold text-terra-ink"
                : "border-line-button bg-surface text-ink-3 hover:bg-surface-2",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
