"use client";

import { useQuery } from "@tanstack/react-query";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, api, getReadiness } from "@/lib/api";

function failureText(error: Error) {
  // "network": this app's own server is down; "backend_unreachable": it is up
  // but cannot reach the API behind it.
  if (error instanceof ApiError && (error.kind === "network" || error.code === "backend_unreachable")) {
    return "The backend could not be reached. Is it running?";
  }
  return error.message;
}

/** Shows whether the backend and its database are up, with a retry on failure. */
export function BackendStatus() {
  const readiness = useQuery({
    queryKey: ["health", "ready"],
    queryFn: () => getReadiness(api),
    retry: false,
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-3">
          Backend
          {readiness.isPending ? (
            <Badge variant="outline">Checking…</Badge>
          ) : readiness.isError ? (
            <Badge variant="destructive">Unavailable</Badge>
          ) : (
            <Badge variant="secondary">Connected</Badge>
          )}
        </CardTitle>
        <CardDescription>API and database readiness.</CardDescription>
      </CardHeader>
      {readiness.isError && (
        <CardContent className="flex flex-col items-start gap-3 text-sm">
          <p role="alert">{failureText(readiness.error)}</p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void readiness.refetch()}
            disabled={readiness.isFetching}
          >
            {readiness.isFetching ? "Retrying…" : "Retry"}
          </Button>
        </CardContent>
      )}
    </Card>
  );
}
