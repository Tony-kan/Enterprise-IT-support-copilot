import type { Metadata } from "next";
import { Suspense } from "react";

import { LoadingBlock } from "@/components/common/query-state";
import { TicketsPage } from "@/features/tickets/tickets-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/tickets").title };

export default function Page() {
  // The selected ticket comes from ?ticket=, which is only known per request.
  return (
    <Suspense fallback={<LoadingBlock label="Loading your tickets" />}>
      <TicketsPage view="detail" />
    </Suspense>
  );
}
