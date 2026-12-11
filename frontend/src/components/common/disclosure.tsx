"use client";

import { type ReactNode, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Detail on demand: a text toggle that shows or hides a region below it,
 * closed by default. Pass `open` and `onOpenChange` to control it from outside
 * (for example to close it when the conversation restarts).
 */
export function Disclosure({
  showLabel,
  hideLabel,
  open: controlledOpen,
  onOpenChange,
  className,
  regionClassName,
  children,
}: {
  showLabel: string;
  hideLabel: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  regionClassName?: string;
  children: ReactNode;
}) {
  const id = useId();
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;

  function toggle() {
    const next = !open;
    if (controlledOpen === undefined) setUncontrolledOpen(next);
    onOpenChange?.(next);
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Button variant="textToggle" aria-expanded={open} aria-controls={id} onClick={toggle} className="w-fit">
        {open ? hideLabel : showLabel}
      </Button>
      <div id={id} hidden={!open} className={regionClassName}>
        {open && children}
      </div>
    </div>
  );
}
