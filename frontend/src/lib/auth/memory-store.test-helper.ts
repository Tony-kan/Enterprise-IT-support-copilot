import type { KeyValueStore } from "./session-store";

/** An in-memory KeyValueStore for tests, recording each value's TTL. */
export function memoryStore() {
  const values = new Map<string, string>();
  const ttls = new Map<string, number>();
  const store: KeyValueStore = {
    async get(key) {
      return values.get(key) ?? null;
    },
    async set(key, value, ttlSeconds) {
      values.set(key, value);
      ttls.set(key, ttlSeconds);
    },
    async take(key) {
      const value = values.get(key) ?? null;
      values.delete(key);
      return value;
    },
    async delete(key) {
      values.delete(key);
    },
  };
  return { store, values, ttls };
}
