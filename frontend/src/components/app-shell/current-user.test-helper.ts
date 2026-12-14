import { vi } from "vitest";

import type { CurrentUser } from "@/lib/api";
import type { Role } from "@/lib/roles";

/** A person with the given roles, as useCurrentUser would load them. */
export function person(roles: Role[], overrides: Partial<CurrentUser> = {}): CurrentUser {
  return {
    id: "0fd00385-8c73-4b1a-8079-e2ed7a92e040",
    username: "kondwani.phiri",
    displayName: "Kondwani Phiri",
    email: "kondwani.phiri@crdg.example",
    department: { id: "5646cca7-7e0b-4da6-a307-a0041756ad47", name: "Information Technology" },
    roles,
    ...overrides,
  };
}

/** The fields of useCurrentUser's result that components read, for each state. */
export const userQuery = {
  pending: () => ({ isPending: true, isError: false, isFetching: true, data: undefined, error: null, refetch: vi.fn() }),
  loaded: (user: CurrentUser) => ({
    isPending: false,
    isError: false,
    isFetching: false,
    data: user,
    error: null,
    refetch: vi.fn(),
  }),
  failed: (error: Error) => ({
    isPending: false,
    isError: true,
    isFetching: false,
    data: undefined,
    error,
    refetch: vi.fn(),
  }),
};
