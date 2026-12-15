"use client";

import { useState } from "react";

import { PageHeader } from "@/components/common/page-header";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { TabPanel, Tabs } from "@/components/common/tabs";
import { useCurrentUser } from "@/features/identity/use-current-user";
import { holdsAnyRole } from "@/lib/roles";

import { AuditPanel } from "./audit-panel";
import { PeoplePanel } from "./people-panel";
import { SystemPanel } from "./system-panel";
import { TeamsPanel } from "./teams-panel";

type Section = "teams" | "people" | "audit" | "system";

const SECTIONS: { value: Section; label: string }[] = [
  { value: "teams", label: "Teams and categories" },
  { value: "people", label: "People" },
  { value: "audit", label: "Audit log" },
  { value: "system", label: "AI and services" },
];

/**
 * Administration for IT and organisation administrators. Both read every
 * section; only IT administrators get the controls that change teams and
 * categories. Presentation only: the API enforces the same rule.
 */
export function AdminPage() {
  const me = useCurrentUser();
  const [section, setSection] = useState<Section>("teams");

  return (
    <div className="flex max-w-[1000px] flex-col gap-8">
      <PageHeader
        title="Administration"
        subtitle="Support teams and categories, the people who use Copilot, the audit log and how this deployment is set up."
      />
      {me.isPending ? (
        <LoadingBlock label="Loading administration" />
      ) : me.isError ? (
        // Without the person's roles, no edit control is offered: fail closed.
        <LoadError onRetry={() => void me.refetch()} retrying={me.isFetching}>
          Your roles could not be checked.
        </LoadError>
      ) : (
        <div className="flex flex-col gap-6">
          <Tabs label="Administration sections" idPrefix="admin" tabs={SECTIONS} value={section} onChange={setSection} />
          <TabPanel idPrefix="admin" value={section}>
            {section === "teams" && <TeamsPanel canEdit={holdsAnyRole(me.data.roles, ["it_administrator"])} />}
            {section === "people" && <PeoplePanel />}
            {section === "audit" && <AuditPanel />}
            {section === "system" && <SystemPanel />}
          </TabPanel>
        </div>
      )}
    </div>
  );
}
