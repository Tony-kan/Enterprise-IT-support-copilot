import { describe, expect, it, vi } from "vitest";

vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://localhost:8000");

const { parsePublicEnv } = await import("./env");

describe("parsePublicEnv", () => {
  it("accepts a valid backend URL", () => {
    expect(
      parsePublicEnv({ NEXT_PUBLIC_API_BASE_URL: "http://localhost:8000" }),
    ).toEqual({ NEXT_PUBLIC_API_BASE_URL: "http://localhost:8000" });
  });

  it("rejects a missing backend URL", () => {
    expect(() => parsePublicEnv({})).toThrow();
  });

  it("rejects a value that is not a URL", () => {
    expect(() =>
      parsePublicEnv({ NEXT_PUBLIC_API_BASE_URL: "not-a-url" }),
    ).toThrow();
  });
});
