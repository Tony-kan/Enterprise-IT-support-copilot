import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** IDs, codes, versions and log timestamps, in Source Code Pro. */
export function Mono({ className, children }: { className?: string; children: ReactNode }) {
  return <span className={cn("font-mono", className)}>{children}</span>;
}

/** A ticket or incident id, set off on a terracotta-soft chip. */
export function IdBadge({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-lg bg-terra-soft px-2 py-0.5 font-mono text-sm font-semibold text-terra-ink",
        className,
      )}
    >
      {children}
    </span>
  );
}
