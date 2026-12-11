import { z } from "zod";

import type { ApiClient } from "./client";

export const readinessSchema = z.object({
  status: z.literal("ok"),
  database: z.literal("ok"),
});

export type Readiness = z.infer<typeof readinessSchema>;

/** `GET /health/ready`: resolves when the backend and its database are up. */
export function getReadiness(client: ApiClient): Promise<Readiness> {
  return client.request("/health/ready", readinessSchema);
}
