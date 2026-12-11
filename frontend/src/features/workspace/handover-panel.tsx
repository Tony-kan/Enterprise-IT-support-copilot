"use client";

import { Check, Copy, Send } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Button } from "@/components/ui/button";
import type { Incident } from "@/types";

import { type Accepted, actionsInFlight, handoverText } from "./handover";

type CopyState = "idle" | "copied" | "failed";

/** The handover to the next shift, built from the investigation and the steps the technician accepted. */
export function HandoverPanel({
  incident,
  accepted,
  sent,
  onSend,
}: {
  incident: Incident;
  accepted: Accepted;
  sent: boolean;
  onSend: () => void;
}) {
  const [copy, setCopy] = useState<CopyState>("idle");
  const { handover } = incident;
  const inFlight = actionsInFlight(incident.actions, accepted);

  async function copyText() {
    try {
      await navigator.clipboard.writeText(handoverText(incident, accepted));
      setCopy("copied");
    } catch {
      // Clipboard access can be refused (permissions, insecure origin). Say so.
      setCopy("failed");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-4 py-3 text-[15px] text-ink-2">
        <span>
          To <strong className="text-ink">{handover.to}</strong> · drafted by Relay, edited by you
        </span>
        <span className="text-sm font-semibold text-ok-ink">Updated with your accepted steps</span>
      </div>

      <article aria-label="Handover summary" className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <HandoverSection title="Situation">
          <p>{handover.situation}</p>
        </HandoverSection>
        <HandoverSection title="Likely cause">
          <p>{handover.likelyCause}</p>
        </HandoverSection>
        <HandoverSection title="Already tried">
          <p>{handover.alreadyTried}</p>
        </HandoverSection>
        <HandoverSection title="Actions in flight">
          {inFlight.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {inFlight.map((action) => (
                <li key={action.id}>{action.title}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">None yet. Accept steps on the Investigation tab and they appear here.</p>
          )}
        </HandoverSection>
        <HandoverSection title="Open questions for L3">
          <ul className="list-disc space-y-1 pl-5">
            {handover.openQuestions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </HandoverSection>
        <HandoverSection title="Contacts">
          <p>{handover.contacts}</p>
        </HandoverSection>
      </article>

      <div className="flex flex-wrap items-center gap-2">
        {/* TODO: post the handover to the incident through the API once it exists. */}
        <Button size="touch" onClick={onSend} disabled={sent}>
          {sent ? <Check aria-hidden /> : <Send aria-hidden />}
          {sent ? "Sent to night shift" : "Send handover"}
        </Button>
        <Button variant="secondaryOutline" size="touch" onClick={() => void copyText()}>
          <Copy aria-hidden />
          Copy as text
        </Button>
      </div>
      <p role="status" className="text-sm text-ink-2">
        {[
          sent ? handover.sentStatus : "",
          copy === "copied" ? "Copied as plain text." : "",
          copy === "failed" ? "Couldn’t copy. Select the handover text and copy it instead." : "",
        ]
          .filter(Boolean)
          .join(" ")}
      </p>
    </div>
  );
}

function HandoverSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-base font-bold text-ink">{title}</h3>
      <div className="text-[15px] text-ink-2">{children}</div>
    </section>
  );
}
