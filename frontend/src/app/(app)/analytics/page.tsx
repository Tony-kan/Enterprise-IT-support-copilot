import type { Metadata } from "next";

import { AreaGate } from "@/components/app-shell/area-gate";
import { AnalyticsPage } from "@/features/analytics/analytics-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/analytics").title };

export default function Page() {
  return (
    <AreaGate areaHref="/analytics">
      <AnalyticsPage />
    </AreaGate>
  );
}
