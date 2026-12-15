import type { Metadata } from "next";

import { AreaGate } from "@/components/app-shell/area-gate";
import { AdminPage } from "@/features/admin/admin-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/admin").title };

export default function Page() {
  return (
    <AreaGate areaHref="/admin">
      <AdminPage />
    </AreaGate>
  );
}
