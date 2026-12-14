import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { AreaGate } from "@/components/app-shell/area-gate";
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
    <>
      {/* The content below is behind the role gate, which decides in the
          browser, so the prerender holds no per-request part of its own. The
          marker says the route is dynamic on purpose, which lets the title
          read the incident id (Next.js: blocking-prerender-metadata-runtime). */}
      <Suspense fallback={null}>
        <DynamicMarker />
      </Suspense>
      <AreaGate areaHref="/workspace">
        <Suspense fallback={<LoadingBlock label="Loading the incident" />}>
          <Workspace params={params} />
        </Suspense>
      </AreaGate>
    </>
  );
}

async function DynamicMarker() {
  await connection();
  return null;
}

async function Workspace({ params }: { params: Params }) {
  const { incidentId } = await params;
  if (!incidentIds().includes(incidentId)) notFound();
  return <WorkspacePage incidentId={incidentId} />;
}
