import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";

export default function IncidentNotFound() {
  return (
    <div className="flex max-w-xl flex-col items-start gap-3">
      <h1 className="text-[30px] leading-[1.1] font-bold text-ink">Incident not found</h1>
      <p className="text-base text-muted-foreground">There is no incident with that id in your workspace.</p>
      <Link href="/workspace" className={buttonVariants({ size: "touch" })}>
        Back to the workspace
      </Link>
    </div>
  );
}
