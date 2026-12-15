"use client";

import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { QUESTION_MAX, QUESTION_MIN } from "@/lib/api/agent";
import { cn } from "@/lib/utils";

/**
 * Where the person types. Enter sends; Shift+Enter starts a new line. The
 * text is the parent's, so a question that failed to send comes back here.
 */
export function Composer({
  value,
  onChange,
  onSend,
  sending,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: (question: string) => void;
  sending: boolean;
  placeholder: string;
  className?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  function send(event?: FormEvent) {
    event?.preventDefault();
    if (sending) return;
    const question = value.trim();
    if (question.length < QUESTION_MIN) {
      setError("Describe the problem in a few words first.");
      ref.current?.focus();
      return;
    }
    setError(null);
    onSend(question);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) send(event);
  }

  return (
    <form noValidate onSubmit={send} className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor="chat-question" className="sr-only">
        Your question
      </label>
      <div className="flex items-end gap-2 rounded-2xl border border-line-input bg-surface p-2 focus-within:border-terra">
        <textarea
          id="chat-question"
          ref={ref}
          rows={2}
          maxLength={QUESTION_MAX}
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            onChange(event.target.value);
            if (error) setError(null);
          }}
          onKeyDown={onKeyDown}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "chat-question-error" : "chat-question-hint"}
          className="max-h-48 min-h-11 flex-1 resize-none bg-transparent px-2 py-2 text-base text-ink outline-none placeholder:text-muted-foreground"
        />
        <Button type="submit" size="touch" disabled={sending}>
          {sending ? "Asking…" : "Ask"}
        </Button>
      </div>
      {error ? (
        <p id="chat-question-error" className="text-sm font-semibold text-danger-ink">
          {error}
        </p>
      ) : (
        <p id="chat-question-hint" className="text-[13px] text-muted-foreground max-sm:sr-only">
          Enter to send, Shift+Enter for a new line. Never type a password here.
        </p>
      )}
    </form>
  );
}
