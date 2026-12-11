import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { WorkspacePage } from "@/features/workspace/workspace-page";
import { incidentIds } from "@/services/incidents";

export function generateStaticParams() {
  return incidentIds().map((incidentId) => ({ incidentId }));
}

export async function generateMetadata({ params }: PageProps<"/workspace/[incidentId]">): Promise<Metadata> {
  const { incidentId } = await params;
  return { title: `${incidentId} · Incident workspace` };
}

export default async function Page({ params }: PageProps<"/workspace/[incidentId]">) {
  const { incidentId } = await params;
  if (!incidentIds().includes(incidentId)) notFound();
  return <WorkspacePage incidentId={incidentId} />;
}
