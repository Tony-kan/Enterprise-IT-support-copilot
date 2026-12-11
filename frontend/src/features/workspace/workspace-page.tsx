"use client";

import { useState } from "react";

import { IdBadge } from "@/components/common/mono";
import { Pill, priorityTone } from "@/components/common/pill";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { TabPanel, Tabs } from "@/components/common/tabs";
import type { Incident } from "@/types";

import { type Accepted, defaultAccepted } from "./handover";
import { HandoverPanel } from "./handover-panel";
import { type Feedback, Investigation } from "./investigation";
import { Queue } from "./queue";
import { useIncident } from "./use-workspace";

type Tab = "investigation" | "handover";

const TABS: { value: Tab; label: string }[] = [
  { value: "investigation", label: "Investigation" },
  { value: "handover", label: "Handover summary" },
];

/** Incident workspace (workflow E): the queue beside one incident's investigation and handover. */
export function WorkspacePage({ incidentId }: { incidentId: string }) {
  const incident = useIncident(incidentId);

  return (
    <div className="flex flex-wrap items-start gap-6">
      <Queue currentId={incidentId} />
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-5 min-[900px]:border-l min-[900px]:border-line min-[900px]:pl-6">
        {incident.isPending ? (
          <LoadingBlock label="Loading the incident" />
        ) : incident.isError ? (
          <LoadError onRetry={() => void incident.refetch()} retrying={incident.isFetching}>
            This incident could not be loaded.
          </LoadError>
        ) : incident.data === null ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-base text-muted-foreground">
            There is no incident {incidentId} in your workspace.
          </p>
        ) : (
          <IncidentView key={incident.data.id} incident={incident.data} />
        )}
      </div>
    </div>
  );
}

function IncidentView({ incident }: { incident: Incident }) {
  // One state for both tabs, so accepting a step shows up in the handover.
  const [tab, setTab] = useState<Tab>("investigation");
  const [accepted, setAccepted] = useState<Accepted>(() => defaultAccepted(incident.actions));
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [sent, setSent] = useState(false);

  return (
    <>
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <IdBadge>{incident.id}</IdBadge>
          <Pill tone={priorityTone(incident.priority)}>{incident.priority}</Pill>
          <Pill tone="warn">{incident.responseDue}</Pill>
          <span className="text-sm text-muted-foreground">{incident.opened}</span>
        </div>
        <h1 className="text-[30px] leading-[1.1] font-bold text-ink">{incident.title}</h1>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-lg border border-line bg-surface px-2.5 py-1 text-ink-3">
            Linked: <span className="font-mono">{incident.linked.join(", ")}</span>
          </span>
          <span className="rounded-lg border border-line bg-surface px-2.5 py-1 text-ink-3">{incident.assignment}</span>
        </div>
      </header>

      <Tabs label="Incident views" idPrefix="incident" tabs={TABS} value={tab} onChange={setTab} />

      <TabPanel idPrefix="incident" value={tab} className="outline-none">
        {tab === "investigation" ? (
          <Investigation
            incident={incident}
            accepted={accepted}
            onToggle={(id) => setAccepted((current) => ({ ...current, [id]: !current[id] }))}
            feedback={feedback}
            onFeedback={setFeedback}
          />
        ) : (
          <HandoverPanel incident={incident} accepted={accepted} sent={sent} onSend={() => setSent(true)} />
        )}
      </TabPanel>
    </>
  );
}
