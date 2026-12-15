"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { ChatBubble } from "@/components/common/chat-bubble";
import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { buttonVariants } from "@/components/ui/button";
import { relativeTime } from "@/features/tickets/ticket-text";
import type { Conversation } from "@/lib/api/agent";
import { ApiError } from "@/lib/api/errors";

import { Composer } from "./composer";
import { Reply } from "./reply";
import { useAsk, useConversation, useConversations } from "./use-conversation";

const TITLE = "Chat with Copilot";

/**
 * Chat with Copilot: questions answered only from the approved IT documents
 * the person may read, with the sources each answer cites
 * (PROJECT_OVERVIEW.md §7.4, §18.7). The open conversation lives in ?c=.
 */
export function ChatPage() {
  const id = useSearchParams().get("c");
  // A fresh screen per conversation: drafts and errors do not carry across.
  return <ChatSession key={id ?? "new"} id={id} />;
}

function ChatSession({ id }: { id: string | null }) {
  const router = useRouter();
  const conversation = useConversation(id);
  const ask = useAsk();
  const [draft, setDraft] = useState("");

  function send(question: string) {
    setDraft("");
    ask.mutate(
      { conversationId: id, question },
      {
        onSuccess: (data) => {
          if (!id) router.replace(`/chat?c=${data.id}`, { scroll: false });
        },
        // Nothing typed is lost: the question goes back in the box.
        onError: () => setDraft(question),
      },
    );
  }

  const pending = ask.isPending ? ask.variables.question : null;
  const composer = (
    <Composer
      value={draft}
      onChange={setDraft}
      onSend={send}
      sending={ask.isPending}
      placeholder={id ? "Ask a follow-up question" : "e.g. The card reader on till 3 is not found"}
    />
  );
  const sendError = ask.isError && (
    <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-[15px] text-danger-ink">
      Copilot could not reply: {ask.error.message} Your question is back in the box; send it again.
    </p>
  );

  if (!id) {
    return (
      <Column>
        <PageHeader
          title={TITLE}
          subtitle="Ask about an IT problem in your own words. Answers come only from the approved IT documents you’re allowed to read, with their sources."
        />
        {pending && <Exchange question={pending} />}
        {sendError}
        {composer}
        {!pending && <RecentConversations />}
      </Column>
    );
  }

  if (conversation.isPending) {
    return (
      <Column>
        <PageHeader title={TITLE} />
        <LoadingBlock label="Loading the conversation" />
      </Column>
    );
  }
  if (conversation.isError) {
    const missing = conversation.error instanceof ApiError && conversation.error.status === 404;
    return (
      <Column>
        <PageHeader title={TITLE} actions={<NewConversation />} />
        {missing ? (
          <p role="alert" className="text-base text-ink-2">
            This conversation doesn’t exist, or it isn’t yours.{" "}
            <Link href="/chat" className="text-terra-text underline underline-offset-[3px]">
              Start a new one
            </Link>
            .
          </p>
        ) : (
          <LoadError onRetry={() => void conversation.refetch()} retrying={conversation.isFetching}>
            This conversation could not be loaded.
          </LoadError>
        )}
      </Column>
    );
  }

  return (
    <Column>
      <PageHeader title={TITLE} subtitle={conversation.data.title} actions={<NewConversation />} />
      <Messages conversation={conversation.data} pending={pending} asking={ask.isPending} onAskAgain={send} />
      {sendError}
      <div className="sticky bottom-0 -mx-1 bg-background px-1 pt-2 pb-4">{composer}</div>
    </Column>
  );
}

function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6">{children}</div>;
}

function NewConversation() {
  return (
    <Link href="/chat" className={buttonVariants({ variant: "secondaryOutline", size: "touch" })}>
      New conversation
    </Link>
  );
}

/** A question on its way, and Copilot looking for the answer. */
function Exchange({ question }: { question: string }) {
  return (
    <>
      <ChatBubble from="user">{question}</ChatBubble>
      <ChatBubble from="assistant">
        <p role="status" className="animate-pulse text-ink-3">
          Looking through the IT documents…
        </p>
      </ChatBubble>
    </>
  );
}

function Messages({
  conversation,
  pending,
  asking,
  onAskAgain,
}: {
  conversation: Conversation;
  pending: string | null;
  asking: boolean;
  onAskAgain: (question: string) => void;
}) {
  const latest = useRef<HTMLDivElement>(null);
  const count = conversation.messages.length + (pending ? 1 : 0);
  useEffect(() => {
    latest.current?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }, [count]);

  const { messages } = conversation;
  return (
    <section aria-label="Conversation" className="flex flex-col gap-6">
      {messages.map((message, index) => {
        const isLast = index === messages.length - 1;
        const anchor = isLast && !pending ? latest : undefined;
        if (message.speaker === "user") {
          return (
            <div key={message.id} ref={anchor}>
              <ChatBubble from="user">{message.text}</ChatBubble>
            </div>
          );
        }
        const asked = messages[index - 1];
        const question = asked?.speaker === "user" ? asked.text : null;
        return (
          <div key={message.id} ref={anchor} className="scroll-mt-6">
            <ChatBubble from="assistant">
              <Reply
                message={message}
                question={question}
                asking={asking}
                onAskAgain={isLast && question && !pending ? () => onAskAgain(question) : undefined}
              />
            </ChatBubble>
          </div>
        );
      })}
      {pending && (
        <div ref={latest} className="flex scroll-mt-6 flex-col gap-6">
          <Exchange question={pending} />
        </div>
      )}
    </section>
  );
}

/** The person's earlier conversations. A failed read says so; it is never shown as having none. */
function RecentConversations() {
  const conversations = useConversations();
  if (conversations.isPending) return null;
  if (conversations.isError) {
    return (
      <LoadError onRetry={() => void conversations.refetch()} retrying={conversations.isFetching}>
        Your earlier conversations could not be loaded. You can still ask a new question.
      </LoadError>
    );
  }
  if (conversations.data.length === 0) return null;
  return (
    <section aria-labelledby="recent-heading" className="flex flex-col gap-2">
      <h2 id="recent-heading" className="text-sm font-semibold text-ink-3">
        Earlier conversations
      </h2>
      <ul className="flex flex-col divide-y divide-line-soft rounded-xl border border-line bg-surface">
        {conversations.data.map((c) => (
          <li key={c.id}>
            <Link
              href={`/chat?c=${c.id}`}
              className="flex min-h-11 items-center justify-between gap-4 px-4 py-2.5 hover:bg-surface-2"
            >
              <span className="min-w-0 truncate text-[15px] text-ink">{c.title}</span>
              <span className="shrink-0 text-sm text-muted-foreground">{relativeTime(c.updatedAt)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
