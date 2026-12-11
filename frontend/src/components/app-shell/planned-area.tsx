import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { AppArea } from "@/lib/navigation";

/** Placeholder for an area of the product that is specified but not built. */
export function PlannedArea({ area }: { area: AppArea }) {
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{area.title}</h1>
          <Badge variant="outline">Planned</Badge>
        </div>
        <p className="text-muted-foreground">{area.summary}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Not built yet</CardTitle>
          <CardDescription>
            For {area.audience.toLowerCase()}. Specified in PROJECT_OVERVIEW.md{" "}
            {area.specification}. Nothing on this page works yet.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            {area.planned.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
