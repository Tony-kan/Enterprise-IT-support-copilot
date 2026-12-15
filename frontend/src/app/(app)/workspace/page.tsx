import type { Metadata } from "next";
import { Suspense } from "react";

import { AreaGate } from "@/components/app-shell/area-gate";
import { LoadingBlock } from "@/components/common/query-state";
import { WorkspacePage } from "@/features/workspace/workspace-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/workspace").title };

export default function Page() {
  // The selected ticket comes from the query string, known per request.
  return (
    <AreaGate areaHref="/workspace">
      <Suspense fallback={<LoadingBlock label="Loading your tickets" />}>
        <WorkspacePage />
      </Suspense>
    </AreaGate>
  );
}
