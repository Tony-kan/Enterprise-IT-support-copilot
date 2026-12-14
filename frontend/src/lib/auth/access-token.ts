import "server-only";

import { IdentityProviderUnavailableError, SessionEndedError, refreshTokens, type TokenResult } from "./oidc";
import { redisStore } from "./redis-store";
import {
  deleteSession,
  readSession,
  sessionTtlSeconds,
  type KeyValueStore,
  type StoredSession,
  updateSession,
} from "./session-store";

/** Refresh this long before expiry, so a token does not lapse on its way to the API. */
export const REFRESH_MARGIN_MS = 30_000;

export type AccessTokenDeps = {
  store: KeyValueStore;
  refresh: (refreshToken: string) => Promise<TokenResult>;
  now: () => number;
};

const defaultDeps: AccessTokenDeps = { store: redisStore, refresh: refreshTokens, now: Date.now };

// Parallel requests from one browser share one refresh. Within one server
// process only; across processes, Keycloak's default of not revoking used
// refresh tokens keeps a concurrent refresh harmless.
const refreshing = new Map<string, Promise<string | null>>();

/**
 * A current access token for the session, refreshing it when it is about to
 * expire. Resolves null when there is no session or it has ended (the caller
 * then forwards the request without a token and the API answers 401). Throws
 * IdentityProviderUnavailableError when a refresh is needed but the provider
 * cannot be reached: that is an outage, not a sign-out.
 */
export async function accessTokenFor(
  sessionId: string,
  deps: AccessTokenDeps = defaultDeps,
): Promise<string | null> {
  const session = await readSession(deps.store, sessionId);
  if (!session) return null;
  if (session.accessTokenExpiresAt - deps.now() > REFRESH_MARGIN_MS) return session.accessToken;
  if (!session.refreshToken) {
    await deleteSession(deps.store, sessionId);
    return null;
  }
  let pending = refreshing.get(sessionId);
  if (!pending) {
    pending = refreshSession(sessionId, session, session.refreshToken, deps).finally(() =>
      refreshing.delete(sessionId),
    );
    refreshing.set(sessionId, pending);
  }
  return pending;
}

async function refreshSession(
  sessionId: string,
  session: StoredSession,
  refreshToken: string,
  deps: AccessTokenDeps,
): Promise<string | null> {
  let tokens: TokenResult;
  try {
    tokens = await deps.refresh(refreshToken);
  } catch (error) {
    if (error instanceof SessionEndedError) {
      await deleteSession(deps.store, sessionId);
      return null;
    }
    throw error instanceof IdentityProviderUnavailableError
      ? error
      : new IdentityProviderUnavailableError(error);
  }
  const nextRefreshToken = tokens.refreshToken ?? refreshToken;
  const updated: StoredSession = {
    ...session,
    accessToken: tokens.accessToken,
    accessTokenExpiresAt: deps.now() + (tokens.expiresIn ?? 300) * 1000,
    refreshToken: nextRefreshToken,
    idToken: tokens.idToken ?? session.idToken,
  };
  await updateSession(
    deps.store,
    sessionId,
    updated,
    sessionTtlSeconds({ ...tokens, refreshToken: nextRefreshToken }),
  );
  return updated.accessToken;
}
