"use client";

import { ArrowUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Message box. Visual only in the prototype: nothing reads what is typed.
 * The send button is not filled: a step's primary option is the one filled
 * button in view (docs/design/frontend-prototype.md §11.3).
 * TODO: send the message to the conversation API once it exists.
 */
export function Composer({ id = "composer", className }: { id?: string; className?: string }) {
  return (
    <form
      className={cn(
        "flex items-center gap-1 rounded-2xl border border-line-input bg-surface py-1 pr-1 pl-4 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-terra",
        className,
      )}
      onSubmit={(event) => event.preventDefault()}
    >
      <label htmlFor={id} className="sr-only">
        Message Copilot
      </label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        placeholder="Reply, or describe a different problem…"
        className="min-h-11 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted-foreground focus-visible:outline-none"
      />
      <Button type="submit" variant="ghost" size="icon-touch" className="text-terra-text" aria-label="Send">
        <ArrowUp aria-hidden />
      </Button>
    </form>
  );
}
