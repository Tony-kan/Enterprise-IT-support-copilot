import type { Metadata } from "next";

import { KnowledgePage } from "@/features/knowledge/knowledge-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/knowledge").title };

export default function Page() {
  return <KnowledgePage />;
}
