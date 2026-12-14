import { z } from "zod";

import { isRole, type Role } from "@/lib/roles";

import type { ApiClient } from "./client";

export const currentUserSchema = z
  .object({
    id: z.uuid(),
    username: z.string(),
    display_name: z.string(),
    email: z.string().nullable(),
    department: z.object({ id: z.uuid(), name: z.string() }).nullable(),
    // A role this build does not know grants nothing here, rather than
    // failing the whole response.
    roles: z.array(z.string()).transform((roles) => roles.filter(isRole)),
  })
  .transform((user) => ({
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    email: user.email,
    department: user.department,
    roles: user.roles as Role[],
  }));

export type CurrentUser = z.infer<typeof currentUserSchema>;

/** `GET /identity/me`: the signed-in person, their department and roles. */
export function getCurrentUser(client: ApiClient): Promise<CurrentUser> {
  return client.request("/identity/me", currentUserSchema);
}
