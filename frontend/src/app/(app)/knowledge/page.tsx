import type { Metadata } from "next";

import { PlannedArea } from "@/components/app-shell/planned-area";
import { areaByHref } from "@/lib/navigation";

const area = areaByHref("/knowledge");

export const metadata: Metadata = { title: area.title };

export default function Page() {
  return <PlannedArea area={area} />;
}
