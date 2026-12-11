import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

export type DotTone = "ok" | "warn" | "info" | "neutral";

const DOT: Record<DotTone, string> = {
  ok: "bg-ok",
  warn: "bg-warn-dot",
  info: "bg-info",
  neutral: "bg-line-strong",
};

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
