import type { Metadata } from "next";

import { AreaGate } from "@/components/app-shell/area-gate";
import { BackendStatus } from "@/components/app-shell/backend-status";
import { PlannedArea } from "@/components/app-shell/planned-area";
import { areaByHref } from "@/lib/navigation";

const area = areaByHref("/admin");

export const metadata: Metadata = { title: area.title };

export default function Page() {
  return (
    <AreaGate areaHref="/admin">
      <PlannedArea area={area}>
        {/* The one live check in the app: the backend's readiness endpoint. */}
        <BackendStatus />
      </PlannedArea>
    </AreaGate>
  );
}
