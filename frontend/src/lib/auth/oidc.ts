import "server-only";

import * as client from "openid-client";

import { serverConfig } from "./server-config";

/** The identity provider could not be reached or answered with a server error. */
export class IdentityProviderUnavailableError extends Error {
  constructor(cause: unknown) {
    super("The identity provider is unavailable.", { cause });
    this.name = "IdentityProviderUnavailableError";
  }
}

/** The provider refused the refresh token: the person must sign in again. */
export class SessionEndedError extends Error {
  constructor(cause: unknown) {
    super("The sign-in session has ended.", { cause });
    this.name = "SessionEndedError";
  }
}

/** What the app keeps from a token response. */
export type TokenResult = {
  accessToken: string;
  /** Seconds until the access token expires. */
  expiresIn: number | undefined;
  refreshToken: string | undefined;
  idToken: string | undefined;
  /** Keycloak's refresh-token lifetime in seconds; not part of the standard. */
  refreshExpiresIn: unknown;
};

export function tokenResult(response: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers): TokenResult {
  return {
    accessToken: response.access_token,
    expiresIn: response.expiresIn(),
    refreshToken: response.refresh_token,
    idToken: response.id_token,
    refreshExpiresIn: response.refresh_expires_in,
  };
}

let configuration: Promise<client.Configuration> | undefined;

/** The provider's metadata, discovered once and reused. A failure is retried next time. */
export function oidcConfiguration(): Promise<client.Configuration> {
  configuration ??= discover().catch((error: unknown) => {
    configuration = undefined;
    throw new IdentityProviderUnavailableError(error);
  });
  return configuration;
}

async function discover(): Promise<client.Configuration> {
  const config = serverConfig();
  const issuer = new URL(config.OIDC_ISSUER);
  // openid-client refuses plain http. Local Keycloak on localhost is the one exception.
  const local =
    issuer.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(issuer.hostname);
  return client.discovery(
    issuer,
    config.OIDC_CLIENT_ID,
    config.OIDC_CLIENT_SECRET,
    undefined,
    local ? { execute: [client.allowInsecureRequests] } : undefined,
  );
}

export function callbackUrl(): URL {
  return new URL("/auth/callback", serverConfig().APP_BASE_URL);
}

export function signedOutUrl(): URL {
  return new URL("/auth/signed-out", serverConfig().APP_BASE_URL);
}

/** Exchange a refresh token. Throws SessionEndedError or IdentityProviderUnavailableError. */
export async function refreshTokens(refreshToken: string): Promise<TokenResult> {
  const config = await oidcConfiguration();
  try {
    return tokenResult(await client.refreshTokenGrant(config, refreshToken));
  } catch (error) {
    // invalid_grant: the refresh token expired or the session was ended at
    // the provider (signed out elsewhere, disabled account).
    if (error instanceof client.ResponseBodyError && error.error === "invalid_grant") {
      throw new SessionEndedError(error);
    }
    throw new IdentityProviderUnavailableError(error);
  }
}
