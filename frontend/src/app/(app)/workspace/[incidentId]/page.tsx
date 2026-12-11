import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LoadingBlock } from "@/components/common/query-state";
import { WorkspacePage } from "@/features/workspace/workspace-page";
import { incidentIds } from "@/services/incidents";

type Params = PageProps<"/workspace/[incidentId]">["params"];

export function generateStaticParams() {
  return incidentIds().map((incidentId) => ({ incidentId }));
}

export async function generateMetadata({ params }: PageProps<"/workspace/[incidentId]">): Promise<Metadata> {
  const { incidentId } = await params;
  return { title: `${incidentId} · Incident workspace` };
}

/*
 * The params are read inside <Suspense> so a navigation can show the
 * placeholder at once instead of waiting on URL data (Next.js instant
 * navigation). Known incidents from generateStaticParams are prerendered,
 * so their shell already holds the workspace.
 */
export default function Page({ params }: PageProps<"/workspace/[incidentId]">) {
  return (
    <Suspense fallback={<LoadingBlock label="Loading the incident" />}>
      <Workspace params={params} />
    </Suspense>
  );
}

async function Workspace({ params }: { params: Params }) {
  const { incidentId } = await params;
  if (!incidentIds().includes(incidentId)) notFound();
  return <WorkspacePage incidentId={incidentId} />;
}
