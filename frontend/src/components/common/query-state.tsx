"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

/** What a screen shows while its data loads. */
export function LoadingBlock({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-col gap-3">
      <span className="sr-only">{label}</span>
      <Skeleton className="h-9 w-2/3 max-w-md bg-line-soft" />
      <Skeleton className="h-5 w-1/2 max-w-sm bg-line-soft" />
      <Skeleton className="h-40 w-full bg-line-soft" />
    </div>
  );
}

/** A failed read, with a way to try again. Never shown as an empty result. */
export function LoadError({
  children,
  onRetry,
  retrying,
}: {
  children: ReactNode;
  onRetry: () => void;
  retrying: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-2xl border border-line bg-danger-soft p-5 text-danger-ink"
    >
      <p className="text-base font-semibold">{children}</p>
      <Button variant="secondaryOutline" size="touch" onClick={onRetry} disabled={retrying}>
        {retrying ? "Trying again…" : "Try again"}
      </Button>
    </div>
  );
}
