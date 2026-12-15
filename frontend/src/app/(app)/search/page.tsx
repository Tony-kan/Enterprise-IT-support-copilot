import type { Metadata } from "next";
import { Suspense } from "react";

import { AreaGate } from "@/components/app-shell/area-gate";
import { LoadingBlock } from "@/components/common/query-state";
import { SearchPage } from "@/features/search/search-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/search").title };

export default function Page() {
  // The query comes from the query string, known per request.
  return (
    <AreaGate areaHref="/search">
      <Suspense fallback={<LoadingBlock label="Loading search" />}>
        <SearchPage />
      </Suspense>
    </AreaGate>
  );
}
