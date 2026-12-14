import type { Metadata } from "next";
import { Suspense } from "react";

import { AreaGate } from "@/components/app-shell/area-gate";
import { LoadingBlock } from "@/components/common/query-state";
import { TicketsPage } from "@/features/tickets/tickets-page";

export const metadata: Metadata = { title: "Raise a ticket" };

export default function Page() {
  return (
    <AreaGate areaHref="/tickets">
      <Suspense fallback={<LoadingBlock label="Loading your tickets" />}>
        <TicketsPage view="new" />
      </Suspense>
    </AreaGate>
  );
}
