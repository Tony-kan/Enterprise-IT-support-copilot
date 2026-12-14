import { describe, expect, it } from "vitest";

import { cookiesAreSecure, parseServerConfig } from "./server-config";

const VALID = {
  APP_BASE_URL: "http://localhost:3000",
  API_BASE_URL: "http://localhost:8000",
  OIDC_ISSUER: "http://localhost:8180/realms/relay",
  OIDC_CLIENT_ID: "relay-web",
  OIDC_CLIENT_SECRET: "a-secret-value",
  REDIS_URL: "redis://:pw@localhost:6380/0",
};

describe("parseServerConfig", () => {
  it("accepts a complete configuration and defaults the scopes", () => {
    expect(parseServerConfig(VALID).OIDC_SCOPES).toBe("openid profile email");
  });

  it("names missing variables without echoing any value", () => {
    const parse = () => parseServerConfig({ ...VALID, OIDC_CLIENT_SECRET: undefined, REDIS_URL: "a-secret-value" });

    expect(parse).toThrow(/OIDC_CLIENT_SECRET.*REDIS_URL|REDIS_URL.*OIDC_CLIENT_SECRET/);
    expect(parse).not.toThrow(/a-secret-value/);
  });
});

describe("cookiesAreSecure", () => {
  it("is on for https and off for local http", () => {
    expect(cookiesAreSecure(parseServerConfig({ ...VALID, APP_BASE_URL: "https://relay.crdg.example" }))).toBe(true);
    expect(cookiesAreSecure(parseServerConfig(VALID))).toBe(false);
  });
});
