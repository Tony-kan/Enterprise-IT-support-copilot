import type { z } from "zod";

import { ApiError, problemSchema } from "./errors";

export type ApiClient = {
  /**
   * Request `path` (relative to the API base, e.g. `/health`) and validate the
   * JSON response with `schema`. Resolves with the parsed body; rejects with an
   * `ApiError` for every kind of failure, so callers handle one error type.
   */
  request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T>;
};

type ClientOptions = {
  /** API root including the version prefix, e.g. `http://localhost:8000/api/v1`. */
  baseUrl: string;
  fetch?: typeof fetch;
};

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export function createApiClient({ baseUrl, fetch: fetchImpl = fetch }: ClientOptions): ApiClient {
  const root = baseUrl.replace(/\/+$/, "");

  return {
    async request<T>(path: string, schema: z.ZodType<T>, init?: RequestInit): Promise<T> {
      let response: Response;
      try {
        response = await fetchImpl(`${root}${path}`, {
          ...init,
          headers: { Accept: "application/json", ...init?.headers },
        });
      } catch (cause) {
        throw new ApiError({
          kind: "network",
          message: "The server could not be reached.",
          cause,
        });
      }

      const body = await readJson(response);

      if (!response.ok) {
        const problem = problemSchema.safeParse(body);
        if (problem.success) {
          throw new ApiError({
            kind: "http",
            status: response.status,
            code: problem.data.code,
            message: problem.data.detail ?? problem.data.title,
            fieldErrors: problem.data.errors,
          });
        }
        // An error without a problem body, e.g. from a proxy in front of the API.
        throw new ApiError({
          kind: "http",
          status: response.status,
          message: `The server responded with status ${response.status}.`,
        });
      }

      const parsed = schema.safeParse(body);
      if (!parsed.success) {
        throw new ApiError({
          kind: "invalid_response",
          status: response.status,
          message: "The server sent a response this app does not understand.",
          cause: parsed.error,
        });
      }
      return parsed.data;
    },
  };
}
