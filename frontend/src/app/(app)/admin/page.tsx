import type { Metadata } from "next";

import { BackendStatus } from "@/components/app-shell/backend-status";
import { PlannedArea } from "@/components/app-shell/planned-area";
import { areaByHref } from "@/lib/navigation";

const area = areaByHref("/admin");

export const metadata: Metadata = { title: area.title };

export default function Page() {
  return (
    <PlannedArea area={area}>
      {/* The one live check in the app: the backend's readiness endpoint. */}
      <BackendStatus />
    </PlannedArea>
  );
}
