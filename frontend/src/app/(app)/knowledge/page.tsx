import type { Metadata } from "next";

import { AreaGate } from "@/components/app-shell/area-gate";
import { KnowledgePage } from "@/features/knowledge/knowledge-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/knowledge").title };

export default function Page() {
  return (
    <AreaGate areaHref="/knowledge">
      <KnowledgePage />
    </AreaGate>
  );
}
