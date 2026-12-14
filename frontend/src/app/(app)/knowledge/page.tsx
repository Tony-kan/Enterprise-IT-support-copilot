import type { Metadata } from "next";
import { Suspense } from "react";

import { AreaGate } from "@/components/app-shell/area-gate";
import { LoadingBlock } from "@/components/common/query-state";
import { KnowledgePage } from "@/features/knowledge/knowledge-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/knowledge").title };

export default function Page() {
  return (
    <AreaGate areaHref="/knowledge">
      {/* The filter and selected document come from the query string. */}
      <Suspense fallback={<LoadingBlock label="Loading the library" />}>
        <KnowledgePage />
      </Suspense>
    </AreaGate>
  );
}
