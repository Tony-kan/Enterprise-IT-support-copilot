import "server-only";

import { createHash, randomBytes } from "node:crypto";

import { z } from "zod";

/**
 * Server-side sessions (docs/adr/0011). The browser holds only a random id in
 * an httpOnly cookie; the tokens stay here. Keys are hashed, so the store's
 * contents do not reveal which cookie value opens which session.
 */

export type KeyValueStore = {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** Read and delete in one step, so a value can be used only once. */
  take(key: string): Promise<string | null>;
  delete(key: string): Promise<void>;
};

const sessionSchema = z.object({
  accessToken: z.string().min(1),
  /** Milliseconds since the epoch. */
  accessTokenExpiresAt: z.number(),
  refreshToken: z.string().min(1).optional(),
  /** Kept for `id_token_hint` at sign-out. */
  idToken: z.string().min(1).optional(),
  createdAt: z.number(),
});

export type StoredSession = z.infer<typeof sessionSchema>;

const loginStateSchema = z.object({
  codeVerifier: z.string().min(1),
  state: z.string().min(1),
  nonce: z.string().min(1),
  returnTo: z.string().min(1),
});

export type LoginState = z.infer<typeof loginStateSchema>;

/** Sign-in must finish within this many seconds of starting. */
export const LOGIN_STATE_TTL_SECONDS = 600;

/** Upper bound on a session, whatever the identity provider says. */
export const MAX_SESSION_SECONDS = 12 * 60 * 60;

function storeKey(kind: "session" | "login", id: string): string {
  return `relay:${kind}:${createHash("sha256").update(id).digest("base64url")}`;
}

function newId(): string {
  return randomBytes(32).toString("base64url");
}

function parse<T>(schema: z.ZodType<T>, raw: string | null): T | null {
  if (raw === null) return null;
  try {
    const result = schema.safeParse(JSON.parse(raw));
    // A malformed entry is treated as missing: the user signs in again.
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function createSession(
  store: KeyValueStore,
  session: StoredSession,
  ttlSeconds: number,
): Promise<string> {
  const id = newId();
  await store.set(storeKey("session", id), JSON.stringify(session), ttlSeconds);
  return id;
}

export async function readSession(store: KeyValueStore, id: string): Promise<StoredSession | null> {
  return parse(sessionSchema, await store.get(storeKey("session", id)));
}

export async function updateSession(
  store: KeyValueStore,
  id: string,
  session: StoredSession,
  ttlSeconds: number,
): Promise<void> {
  await store.set(storeKey("session", id), JSON.stringify(session), ttlSeconds);
}

export async function deleteSession(store: KeyValueStore, id: string): Promise<void> {
  await store.delete(storeKey("session", id));
}

export async function saveLoginState(store: KeyValueStore, login: LoginState): Promise<string> {
  const id = newId();
  await store.set(storeKey("login", id), JSON.stringify(login), LOGIN_STATE_TTL_SECONDS);
  return id;
}

/** The login state for `id`, consumed: a second callback with it finds nothing. */
export async function takeLoginState(store: KeyValueStore, id: string): Promise<LoginState | null> {
  return parse(loginStateSchema, await store.take(storeKey("login", id)));
}

/**
 * How long to keep a session. It lasts as long as it can still be refreshed:
 * the refresh token's lifetime when the provider states it (Keycloak's
 * `refresh_expires_in`), otherwise the cap, or just the access token's
 * lifetime when there is no refresh token.
 */
export function sessionTtlSeconds(tokens: {
  expiresIn: number | undefined;
  refreshToken: string | undefined;
  refreshExpiresIn: unknown;
}): number {
  const accessSeconds = tokens.expiresIn ?? 300;
  let ttl: number;
  if (!tokens.refreshToken) ttl = accessSeconds;
  else if (typeof tokens.refreshExpiresIn === "number" && tokens.refreshExpiresIn > 0) {
    ttl = tokens.refreshExpiresIn;
  } else ttl = MAX_SESSION_SECONDS;
  return Math.max(60, Math.min(Math.floor(ttl), MAX_SESSION_SECONDS));
}
