import type { Metadata } from "next";
import { Suspense } from "react";

import { AreaGate } from "@/components/app-shell/area-gate";
import { LoadingBlock } from "@/components/common/query-state";
import { QueuePage } from "@/features/queue/queue-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/queue").title };

export default function Page() {
  // The view and selected ticket come from the query string, known per request.
  return (
    <AreaGate areaHref="/queue">
      <Suspense fallback={<LoadingBlock label="Loading the queue" />}>
        <QueuePage />
      </Suspense>
    </AreaGate>
  );
}
