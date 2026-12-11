import { publicEnv } from "@/lib/env";

import { createApiClient } from "./client";

/** The app's API client, pointed at the configured backend. */
export const api = createApiClient({
  baseUrl: `${publicEnv.NEXT_PUBLIC_API_BASE_URL}/api/v1`,
});

export { ApiError } from "./errors";
export type { ApiErrorKind, FieldError, Problem } from "./errors";
export { getReadiness } from "./health";
export type { Readiness } from "./health";
