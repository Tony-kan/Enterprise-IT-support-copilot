import type { Metadata } from "next";

import { AnalyticsPage } from "@/features/analytics/analytics-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/analytics").title };

export default function Page() {
  return <AnalyticsPage />;
}
