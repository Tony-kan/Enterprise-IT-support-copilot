import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Tone } from "@/types";

/** Background and text for each tone: a soft fill with its matching ink. */
export const TONE_CLASSES: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok-ink",
  warn: "bg-warn-soft text-warn-ink",
  info: "bg-info-soft text-info-ink",
  danger: "bg-danger-soft text-danger-ink",
  neutral: "bg-sidebar text-ink-3",
  accent: "bg-terra-soft text-terra-ink",
};

/** Small status label. The only text allowed below 13px is 12px inside a pill. */
export function Pill({
  tone = "neutral",
  className,
  children,
}: {
  tone?: Tone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] leading-5 font-semibold whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Priority pills: P2 danger, P3 warn, P4 neutral. */
export function priorityTone(priority: string): Tone {
  if (priority.startsWith("P1") || priority.startsWith("P2")) return "danger";
  if (priority.startsWith("P3")) return "warn";
  return "neutral";
}
