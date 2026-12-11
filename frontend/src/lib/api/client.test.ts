import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { createApiClient } from "./client";
import { ApiError } from "./errors";

const schema = z.object({ status: z.literal("ok") });

function jsonResponse(body: unknown, status = 200, contentType = "application/json") {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": contentType },
  });
}

function clientReturning(result: Response | Error) {
  const fetchMock = vi.fn<typeof fetch>(async () => {
    if (result instanceof Error) throw result;
    return result;
  });
  return { client: createApiClient({ baseUrl: "http://api.test/api/v1/", fetch: fetchMock }), fetchMock };
}

async function failureOf(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  if (!(error instanceof ApiError)) throw new Error(`Expected ApiError, got ${String(error)}`);
  return error;
}

describe("createApiClient", () => {
  it("joins the base URL and path and returns the validated body", async () => {
    const { client, fetchMock } = clientReturning(jsonResponse({ status: "ok" }));

    await expect(client.request("/health", schema)).resolves.toEqual({ status: "ok" });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://api.test/api/v1/health",
      expect.objectContaining({ headers: { Accept: "application/json" } }),
    );
  });

  it("turns a problem response into an http ApiError with its code and detail", async () => {
    const { client } = clientReturning(
      jsonResponse(
        {
          type: "about:blank",
          title: "Service Unavailable",
          status: 503,
          code: "service_unavailable",
          detail: "The database is not reachable.",
        },
        503,
        "application/problem+json",
      ),
    );

    const error = await failureOf(client.request("/health/ready", schema));

    expect(error.kind).toBe("http");
    expect(error.status).toBe(503);
    expect(error.code).toBe("service_unavailable");
    expect(error.message).toBe("The database is not reachable.");
  });

  it("keeps field errors from a validation problem", async () => {
    const { client } = clientReturning(
      jsonResponse(
        {
          title: "Unprocessable Content",
          status: 422,
          code: "validation_failed",
          detail: "The request is not valid.",
          errors: [{ location: ["body", "count"], message: "Input should be a valid integer", type: "int_parsing" }],
        },
        422,
      ),
    );

    const error = await failureOf(client.request("/x", schema));

    expect(error.fieldErrors.map((field) => field.location)).toEqual([["body", "count"]]);
  });

  it("reports an error status without a problem body as http, not as success", async () => {
    const { client } = clientReturning(new Response("<html>Bad Gateway</html>", { status: 502 }));

    const error = await failureOf(client.request("/health", schema));

    expect(error.kind).toBe("http");
    expect(error.status).toBe(502);
  });

  it("reports an unreachable server as a network error", async () => {
    const { client } = clientReturning(new TypeError("fetch failed"));

    const error = await failureOf(client.request("/health", schema));

    expect(error.kind).toBe("network");
    expect(error.status).toBe(0);
  });

  it("rejects a successful response with an unexpected shape", async () => {
    const { client } = clientReturning(jsonResponse({ status: "maybe" }));

    const error = await failureOf(client.request("/health", schema));

    expect(error.kind).toBe("invalid_response");
  });
});
