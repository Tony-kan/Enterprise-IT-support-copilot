import "server-only";

import { createClient } from "@redis/client";

import type { KeyValueStore } from "./session-store";
import { serverConfig } from "./server-config";

function connect() {
  const redis = createClient({ url: serverConfig().REDIS_URL });
  redis.on("error", (error: unknown) => {
    console.error("Session store connection error", error);
  });
  return redis.connect().then(() => redis);
}

type Connection = ReturnType<typeof connect>;

// One connection per server process. Kept on globalThis so development hot
// reloads reuse it instead of opening a new one on every edit.
const holder = globalThis as typeof globalThis & { __itscRedis?: Connection };

function client(): Connection {
  const existing = holder.__itscRedis;
  if (existing) return existing;
  const connecting = connect().catch((error: unknown) => {
    // Let the next request try to connect again.
    holder.__itscRedis = undefined;
    throw error;
  });
  holder.__itscRedis = connecting;
  return connecting;
}

export const redisStore: KeyValueStore = {
  async get(key) {
    return (await client()).get(key);
  },
  async set(key, value, ttlSeconds) {
    await (await client()).set(key, value, { expiration: { type: "EX", value: ttlSeconds } });
  },
  async take(key) {
    return (await client()).getDel(key);
  },
  async delete(key) {
    await (await client()).del(key);
  },
};
