import { z } from "zod";

const publicEnvSchema = z.object({
  NEXT_PUBLIC_API_BASE_URL: z.url(),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

/**
 * Validates the browser-visible configuration. Everything here is inlined into
 * the client bundle at build time, so it must never hold a secret or key.
 */
export function parsePublicEnv(raw: Record<string, string | undefined>): PublicEnv {
  return publicEnvSchema.parse(raw);
}

// Each variable is referenced as `process.env.NEXT_PUBLIC_*` in full: Next.js
// only inlines literal references, not destructured or computed ones.
export const publicEnv = parsePublicEnv({
  NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
});
