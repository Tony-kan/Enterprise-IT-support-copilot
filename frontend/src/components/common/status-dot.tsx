import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import type { Tone } from "@/types";

export type DotTone = "ok" | "warn" | "info" | "neutral";

const DOT: Record<DotTone, string> = {
  ok: "bg-ok",
  warn: "bg-warn-dot",
  info: "bg-info",
  neutral: "bg-line-strong",
};

/** The dot tone for a status tone; anything else reads as neutral. */
export function dotTone(tone: Tone): DotTone {
  return tone === "ok" || tone === "warn" || tone === "info" ? tone : "neutral";
}

/** Text beside the dot: muted when healthy, the tone's ink and bold when it needs attention. */
const TEXT: Record<DotTone, string> = {
  ok: "text-muted-foreground",
  warn: "font-semibold text-warn-ink",
  info: "font-semibold text-info-ink",
  neutral: "text-muted-foreground",
};

/**
 * Status as an 8px dot and words. The words carry the meaning; the dot only
 * repeats it, so colour is never the only signal.
 */
export function StatusDot({
  tone,
  children,
  className,
}: {
  tone: DotTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", TEXT[tone], className)}>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", DOT[tone])} />
      <span>{children}</span>
    </span>
  );
}
