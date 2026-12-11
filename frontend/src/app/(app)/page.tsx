import Link from "next/link";

import { BackendStatus } from "@/components/app-shell/backend-status";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { APP_AREAS } from "@/lib/navigation";

export default function OverviewPage() {
  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Enterprise IT Support Copilot</h1>
        <p className="text-muted-foreground">
          The application shell is in place. No product features are implemented yet: every
          area below is planned.
        </p>
      </div>

      <BackendStatus />

      <section aria-labelledby="areas-heading" className="flex flex-col gap-3">
        <h2 id="areas-heading" className="text-lg font-semibold">
          Areas
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {APP_AREAS.map((area) => (
            <li key={area.href}>
              <Link href={area.href} className="block h-full rounded-xl focus-visible:outline-2">
                <Card className="h-full transition-colors hover:bg-muted/50">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <area.icon className="size-4" aria-hidden />
                      {area.title}
                      <Badge variant="outline" className="ml-auto">
                        Planned
                      </Badge>
                    </CardTitle>
                    <CardDescription>{area.summary}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
