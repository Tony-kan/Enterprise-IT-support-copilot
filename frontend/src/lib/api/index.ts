import { createApiClient } from "./client";

/**
 * The app's API client. Requests go to this app's own server, which adds the
 * signed-in person's access token and forwards them to the backend
 * (src/app/api/v1, docs/adr/0011). The browser never holds a token.
 */
export const api = createApiClient({ baseUrl: "/api/v1" });

export { ApiError } from "./errors";
export type { ApiErrorKind, FieldError, Problem } from "./errors";
export { getReadiness } from "./health";
export type { Readiness } from "./health";
export { getCurrentUser } from "./identity";
export type { CurrentUser } from "./identity";
