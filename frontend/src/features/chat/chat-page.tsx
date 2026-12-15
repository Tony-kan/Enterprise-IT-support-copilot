"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { ChatBubble } from "@/components/common/chat-bubble";
import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { type Conversation, STEP_RESULT_LABEL, type StepResult } from "@/lib/api/agent";
import { ApiError } from "@/lib/api/errors";

import { Composer } from "./composer";
import { ConversationHistory, ConversationHistorySheet, NewConversationLink } from "./conversation-history";
import { HandoverPanel, useHandover } from "./handover";
import { Reply } from "./reply";
import { useAsk, useConversation } from "./use-conversation";

const TITLE = "Chat with Copilot";

/**
 * Chat with Copilot: questions answered only from the approved IT documents
 * the person may read, with the sources each answer cites
 * (PROJECT_OVERVIEW.md §7.4, §18.7). The open conversation lives in ?c=.
 *
 * The screen fills the window: the conversation scrolls on its own above the
 * question box, which stays in place. The person's conversations sit in a
 * rail beside it when there is room (sized by the container, so the
 * navigation's state does not matter), scrolling on their own too, and in a
 * drawer behind a "Conversations" button when there is not.
 */
export function ChatPage() {
  const id = useSearchParams().get("c");
  return (
    <div className="@container -mb-4 flex min-h-0 flex-1">
      <div className="flex min-h-0 flex-1 gap-8">
        <aside className="hidden min-h-0 w-64 shrink-0 flex-col gap-4 border-r border-line pr-5 @[1040px]:flex">
          <NewConversationLink className="shrink-0 justify-start" />
          <div className="relative min-h-0 flex-1 overflow-y-auto">
            <ConversationHistory currentId={id} />
          </div>
        </aside>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {/* A fresh screen per conversation: drafts and errors do not carry across. */}
          <ChatSession key={id ?? "new"} id={id} />
        </div>
      </div>
    </div>
  );
}

/** What the rail offers, for when it is hidden: the list in a drawer, and a new conversation. */
function NarrowActions({ id }: { id: string | null }) {
  return (
    <div className="flex flex-wrap gap-2 @[1040px]:hidden">
      <ConversationHistorySheet currentId={id} compact />
      {id && <NewConversationLink compact />}
    </div>
  );
}

function ChatSession({ id }: { id: string | null }) {
  const router = useRouter();
  const conversation = useConversation(id);
  const ask = useAsk();
  const handover = useHandover(id ?? "");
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

  function reportStep(step: number, result: StepResult) {
    if (id) ask.mutate({ conversationId: id, step, result });
  }

  // What the person just sent, shown at once while Copilot replies.
  const sent = ask.isPending ? ask.variables : null;
  const pending = sent && ("result" in sent ? STEP_RESULT_LABEL[sent.result] : sent.question);
  const stepFailed = ask.isError && "result" in ask.variables;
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
      {stepFailed
        ? `That was not recorded: ${ask.error.message} The conversation below is as Copilot has it; try again.`
        : `Copilot could not reply: ${ask.error.message} Your question is back in the box; send it again.`}
    </p>
  );

  if (!id) {
    return (
      <Column>
        <PageHeader
          title={TITLE}
          subtitle="Ask about an IT problem in your own words. Answers come only from the approved IT documents you’re allowed to read, with their sources."
          actions={<NarrowActions id={id} />}
        />
        <Scroller>
          {pending && <Exchange sent={pending} searching />}
          {sendError}
          {composer}
        </Scroller>
      </Column>
    );
  }

  if (conversation.isPending) {
    return (
      <Column>
        <PageHeader title={TITLE} actions={<NarrowActions id={id} />} />
        <LoadingBlock label="Loading the conversation" />
      </Column>
    );
  }
  if (conversation.isError) {
    const missing = conversation.error instanceof ApiError && conversation.error.status === 404;
    return (
      <Column>
        <PageHeader title={TITLE} actions={<NarrowActions id={id} />} />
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

  // Handing over is always open to the person, not only when Copilot could not help.
  const handOver = !handover.open && !ask.isPending ? handover.start : undefined;
  return (
    <Column>
      <PageHeader
        title={TITLE}
        subtitle={<span className="line-clamp-1">{conversation.data.title}</span>}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondaryOutline" size="touch" onClick={handover.start} disabled={!handOver}>
              Hand to IT
            </Button>
            <NarrowActions id={id} />
          </div>
        }
      />
      <Scroller>
        <Messages
          conversation={conversation.data}
          pending={pending}
          searching={sent !== null && !("result" in sent)}
          asking={ask.isPending}
          onAskAgain={send}
          onHandOver={handOver}
          onStepResult={reportStep}
        />
        <HandoverPanel flow={handover} />
        {sendError}
      </Scroller>
      {/* Put away while a handover is checked: anything typed would put it out of date. */}
      {!handover.open && <div className="shrink-0">{composer}</div>}
    </Column>
  );
}

function Column({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex min-h-0 w-full max-w-[720px] flex-1 flex-col gap-4">{children}</div>;
}

/** The part of the screen that scrolls: the conversation, not the header or the question box. */
function Scroller({ children }: { children: ReactNode }) {
  return (
    // Positioned, so screen-reader-only labels inside are measured against it and cannot stretch the page.
    <div className="relative -mx-2 flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-2 pt-2 pb-4 [scrollbar-gutter:stable]">
      {children}
    </div>
  );
}

/** What the person sent, on its way, and Copilot working on the reply. */
function Exchange({ sent, searching }: { sent: string; searching: boolean }) {
  return (
    <>
      <ChatBubble from="user">{sent}</ChatBubble>
      <ChatBubble from="assistant">
        <p role="status" className="animate-pulse text-ink-3">
          {searching ? "Looking through the IT documents…" : "One moment…"}
        </p>
      </ChatBubble>
    </>
  );
}

function Messages({
  conversation,
  pending,
  searching,
  asking,
  onAskAgain,
  onHandOver,
  onStepResult,
}: {
  conversation: Conversation;
  pending: string | null;
  searching: boolean;
  asking: boolean;
  onAskAgain: (question: string) => void;
  onHandOver?: () => void;
  onStepResult: (step: number, result: StepResult) => void;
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
                asking={asking}
                onAskAgain={isLast && question && !pending ? () => onAskAgain(question) : undefined}
                onHandOver={isLast && !pending ? onHandOver : undefined}
                onStepResult={onStepResult}
              />
            </ChatBubble>
          </div>
        );
      })}
      {pending && (
        <div ref={latest} className="flex scroll-mt-6 flex-col gap-6">
          <Exchange sent={pending} searching={searching} />
        </div>
      )}
    </section>
  );
}
