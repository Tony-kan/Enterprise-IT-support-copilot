import "server-only";

import { z } from "zod";

/**
 * Server-only configuration for sign-in and the API proxy (docs/adr/0011).
 * None of it reaches the browser: there is no NEXT_PUBLIC_ variable here.
 */
const serverConfigSchema = z.object({
  /** Where this app is served, e.g. http://localhost:3000. Builds redirect URIs. */
  APP_BASE_URL: z.url(),
  /** FastAPI root without the /api/v1 prefix, e.g. http://localhost:8000. */
  API_BASE_URL: z.url(),
  /** The identity provider's issuer, e.g. http://localhost:8180/realms/relay. */
  OIDC_ISSUER: z.url(),
  OIDC_CLIENT_ID: z.string().min(1),
  OIDC_CLIENT_SECRET: z.string().min(1),
  OIDC_SCOPES: z.string().min(1).default("openid profile email"),
  /** Session store, e.g. redis://:password@localhost:6380/0. */
  REDIS_URL: z.url(),
});

export type ServerConfig = z.infer<typeof serverConfigSchema>;

export function parseServerConfig(raw: Record<string, string | undefined>): ServerConfig {
  const result = serverConfigSchema.safeParse(raw);
  if (!result.success) {
    // Name the variables, never their values: some are secrets.
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Invalid or missing server configuration: ${names.join(", ")}`);
  }
  return result.data;
}

let cached: ServerConfig | undefined;

/** Read on first use, so `next build` does not need the secrets. */
export function serverConfig(): ServerConfig {
  cached ??= parseServerConfig({
    APP_BASE_URL: process.env.APP_BASE_URL,
    API_BASE_URL: process.env.API_BASE_URL,
    OIDC_ISSUER: process.env.OIDC_ISSUER,
    OIDC_CLIENT_ID: process.env.OIDC_CLIENT_ID,
    OIDC_CLIENT_SECRET: process.env.OIDC_CLIENT_SECRET,
    OIDC_SCOPES: process.env.OIDC_SCOPES,
    REDIS_URL: process.env.REDIS_URL,
  });
  return cached;
}

/** Cookies are `Secure` whenever the app is served over https. */
export function cookiesAreSecure(config: ServerConfig): boolean {
  return new URL(config.APP_BASE_URL).protocol === "https:";
}
