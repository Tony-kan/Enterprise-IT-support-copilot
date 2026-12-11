"use client";

import { ArrowUp, Paperclip } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Message box. Visual only in the prototype: nothing reads what is typed.
 * TODO: send the message to the conversation API once it exists.
 */
export function Composer({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <form
      className={cn("flex items-center gap-2", className)}
      onSubmit={(event) => event.preventDefault()}
    >
      <label htmlFor={compact ? "composer-compact" : "composer"} className="sr-only">
        Message Relay
      </label>
      <input
        id={compact ? "composer-compact" : "composer"}
        type="text"
        autoComplete="off"
        placeholder="Reply, or describe a different problem…"
        className="min-h-11 min-w-0 flex-1 rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink placeholder:text-muted-foreground"
      />
      {!compact && (
        <Button type="button" variant="secondaryOutline" size="icon-touch" aria-label="Attach a screenshot">
          <Paperclip aria-hidden />
        </Button>
      )}
      {compact ? (
        <Button type="submit" variant="dark" size="icon-touch" className="rounded-full" aria-label="Send">
          <ArrowUp aria-hidden />
        </Button>
      ) : (
        <Button type="submit" size="touch">
          Send
        </Button>
      )}
    </form>
  );
}
