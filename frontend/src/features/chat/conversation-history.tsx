"use client";

import { History, SquarePen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import type { ConversationSummary } from "@/lib/api/agent";
import { cn } from "@/lib/utils";

import { useConversations } from "./use-conversation";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Conversations under day headings, most recent first, as the list already comes. */
export function groupByDay(
  conversations: ConversationSummary[],
  now: Date = new Date(),
): { label: string; conversations: ConversationSummary[] }[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const label = (iso: string) => {
    const at = new Date(iso).getTime();
    if (at >= today) return "Today";
    if (at >= today - DAY_MS) return "Yesterday";
    if (at >= today - 7 * DAY_MS) return "Previous 7 days";
    return "Older";
  };
  const groups: { label: string; conversations: ConversationSummary[] }[] = [];
  for (const conversation of conversations) {
    const name = label(conversation.updatedAt);
    const last = groups.at(-1);
    if (last?.label === name) last.conversations.push(conversation);
    else groups.push({ label: name, conversations: [conversation] });
  }
  return groups;
}

/** Icon-only, named for screen readers and on hover: for a narrow header. */
const COMPACT = "w-11 px-0";

export function NewConversationLink({
  className,
  onNavigate,
  compact = false,
}: {
  className?: string;
  onNavigate?: () => void;
  compact?: boolean;
}) {
  return (
    <Link
      href="/chat"
      onClick={onNavigate}
      aria-label={compact ? "New conversation" : undefined}
      title={compact ? "New conversation" : undefined}
      className={cn(buttonVariants({ variant: "secondaryOutline", size: "touch" }), compact && COMPACT, className)}
    >
      <SquarePen aria-hidden />
      {!compact && "New conversation"}
    </Link>
  );
}

/**
 * The person's conversations, beside the open one on wide screens. A failed
 * read says so and offers a retry; it is never shown as having none.
 */
export function ConversationHistory({ currentId, onNavigate }: { currentId: string | null; onNavigate?: () => void }) {
  const conversations = useConversations();

  if (conversations.isPending) {
    return (
      <div role="status" className="flex flex-col gap-2 px-3">
        <span className="sr-only">Loading your conversations</span>
        {[0, 1, 2, 3].map((n) => (
          <Skeleton key={n} className="h-5 w-full bg-line-soft" />
        ))}
      </div>
    );
  }
  if (conversations.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 rounded-xl bg-danger-soft p-3 text-sm text-danger-ink">
        <p>Your conversations could not be loaded. You can still ask a new question.</p>
        <button
          type="button"
          onClick={() => void conversations.refetch()}
          disabled={conversations.isFetching}
          className="min-h-11 font-semibold underline underline-offset-[3px] disabled:opacity-60"
        >
          {conversations.isFetching ? "Trying again…" : "Try again"}
        </button>
      </div>
    );
  }
  if (conversations.data.length === 0) {
    return <p className="px-3 text-sm text-ink-3">Your conversations will appear here.</p>;
  }
  return (
    <nav aria-label="Your conversations" className="flex flex-col gap-4">
      {groupByDay(conversations.data).map((group) => (
        <section key={group.label} aria-label={group.label} className="flex flex-col gap-0.5">
          <h2 className="px-3 pb-1 text-xs font-semibold tracking-wide text-ink-3 uppercase">{group.label}</h2>
          <ul className="flex flex-col gap-0.5">
            {group.conversations.map((c) => {
              const current = c.id === currentId;
              return (
                <li key={c.id}>
                  <Link
                    href={`/chat?c=${c.id}`}
                    onClick={onNavigate}
                    title={c.title}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex min-h-10 items-center rounded-[10px] px-3 py-2 text-[15px] text-ink-2 hover:bg-surface",
                      current && "bg-surface font-semibold text-ink shadow-nav",
                    )}
                  >
                    <span className="min-w-0 truncate">{c.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

/** The same list in a drawer, for screens too narrow to show it beside the conversation. */
export function ConversationHistorySheet({
  currentId,
  className,
  compact = false,
}: {
  currentId: string | null;
  className?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        aria-label={compact ? "Conversations" : undefined}
        title={compact ? "Conversations" : undefined}
        className={cn(buttonVariants({ variant: "secondaryOutline", size: "touch" }), compact && COMPACT, className)}
      >
        <History aria-hidden />
        {!compact && "Conversations"}
      </SheetTrigger>
      <SheetContent side="left" className="w-[min(320px,85vw)] gap-4 overflow-y-auto bg-background p-4 pt-5">
        <SheetTitle className="px-3 text-lg font-bold text-ink">Your conversations</SheetTitle>
        <NewConversationLink className="mx-1 justify-start" onNavigate={close} />
        <ConversationHistory currentId={currentId} onNavigate={close} />
      </SheetContent>
    </Sheet>
  );
}
