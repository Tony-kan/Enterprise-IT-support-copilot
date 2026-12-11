"use client";

import { useState } from "react";

import { Panes } from "@/components/common/panes";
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
  { value: "handover", label: "Handover" },
];

/** Incident workspace (workflow E): the queue beside one incident's investigation and handover. */
export function WorkspacePage({ incidentId }: { incidentId: string }) {
  const incident = useIncident(incidentId);

  return (
    <Panes
      listClassName="@[820px]:flex-[1_1_260px]"
      detailClassName="@[820px]:flex-[999_1_560px]"
      list={<Queue currentId={incidentId} />}
      detail={
        <div className="flex max-w-[720px] flex-col gap-6">
          {incident.isPending ? (
            <LoadingBlock label="Loading the incident" />
          ) : incident.isError ? (
            <LoadError onRetry={() => void incident.refetch()} retrying={incident.isFetching}>
              This incident could not be loaded.
            </LoadError>
          ) : incident.data === null ? (
            <p className="text-base text-muted-foreground">There is no incident {incidentId} in your workspace.</p>
          ) : (
            <IncidentView key={incident.data.id} incident={incident.data} />
          )}
        </div>
      }
    />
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
        <p className="font-mono text-[13px] text-muted-foreground">
          {incident.id} · {incident.priority.split(" · ")[0]} · linked to {incident.linked.length} others
        </p>
        <h1 className="text-[28px] leading-tight font-bold text-ink">{incident.title}</h1>
        <p className="text-[15px] font-semibold text-warn-ink">{incident.responseDue}</p>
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
