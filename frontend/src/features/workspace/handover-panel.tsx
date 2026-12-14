"use client";

import { type ReactNode, useState } from "react";

import { FOCAL_CARD } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Incident } from "@/types";

import { type Accepted, actionsInFlight, handoverText } from "./handover";

type CopyState = "idle" | "copied" | "failed";

/** The handover to the next shift: four short sections, "In progress" built from the accepted steps. */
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
  const inProgress = actionsInFlight(incident.actions, accepted);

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
      <p className="text-[15px] text-muted-foreground">
        For {handover.to}. Drafted by Copilot, check before sending.
      </p>

      <article aria-label="Handover" className={cn(FOCAL_CARD, "flex flex-col gap-5")}>
        <HandoverSection title="Situation">
          <p>{handover.situation}</p>
        </HandoverSection>
        <HandoverSection title="Cause">
          <p>{handover.cause}</p>
        </HandoverSection>
        <HandoverSection title="In progress">
          {inProgress.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5">
              {inProgress.map((action) => (
                <li key={action.id}>{action.title}</li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nothing yet. Accepted steps appear here.</p>
          )}
        </HandoverSection>
        <HandoverSection title="Still open">
          <p>{handover.stillOpen}</p>
        </HandoverSection>
      </article>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {/* TODO: post the handover to the incident through the API once it exists. */}
        <Button size="touch" onClick={onSend} disabled={sent}>
          {sent ? "Sent to night shift" : "Send handover"}
        </Button>
        <Button variant="ghostLink" className="text-base" onClick={() => void copyText()}>
          Copy
        </Button>
        <span role="status" className="text-sm text-ink-2">
          {copy === "copied" ? "Copied as plain text." : ""}
          {copy === "failed" ? "Couldn’t copy. Select the handover text and copy it instead." : ""}
        </span>
      </div>
    </div>
  );
}

function HandoverSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-muted-foreground">{title}</h3>
      <div className="text-base text-ink-2">{children}</div>
    </section>
  );
}
