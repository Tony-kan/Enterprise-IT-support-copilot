import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "@/lib/api/errors";

const getReadiness = vi.fn();

vi.mock("@/lib/api", async () => {
  const errors = await vi.importActual<typeof import("@/lib/api/errors")>("@/lib/api/errors");
  return { api: {}, ApiError: errors.ApiError, getReadiness: () => getReadiness() };
});

const { BackendStatus } = await import("./backend-status");

function renderStatus() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <BackendStatus />
    </QueryClientProvider>,
  );
}

describe("BackendStatus", () => {
  beforeEach(() => {
    getReadiness.mockReset();
  });
  afterEach(cleanup);

  it("shows a checking state while the request is in flight", () => {
    getReadiness.mockReturnValue(new Promise(() => {}));

    renderStatus();

    expect(screen.getByText("Checking…")).toBeTruthy();
  });

  it("shows connected when the backend is ready", async () => {
    getReadiness.mockResolvedValue({ status: "ok", database: "ok" });

    renderStatus();

    expect(await screen.findByText("Connected")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the server's reason when the backend reports a failure", async () => {
    getReadiness.mockRejectedValue(
      new ApiError({
        kind: "http",
        status: 503,
        code: "service_unavailable",
        message: "The database is not reachable.",
      }),
    );

    renderStatus();

    expect(await screen.findByText("Unavailable")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("The database is not reachable.");
    expect(screen.queryByText("Connected")).toBeNull();
  });

  it("explains an unreachable backend and recovers on retry", async () => {
    getReadiness.mockRejectedValueOnce(
      new ApiError({ kind: "network", message: "The server could not be reached." }),
    );
    getReadiness.mockResolvedValueOnce({ status: "ok", database: "ok" });

    renderStatus();

    expect((await screen.findByRole("alert")).textContent).toContain("could not be reached");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Connected")).toBeTruthy();
  });
});
