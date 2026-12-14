"use client";

import { useQuery } from "@tanstack/react-query";

import { api, getCurrentUser } from "@/lib/api";

export const CURRENT_USER_QUERY_KEY = ["identity", "me"] as const;

/**
 * The signed-in person. Read with all three states in mind: pending, failed
 * (`isError`, with `refetch`) and loaded. A failure is never "no roles".
 */
export function useCurrentUser() {
  return useQuery({
    queryKey: CURRENT_USER_QUERY_KEY,
    queryFn: () => getCurrentUser(api),
    // Roles change rarely; the API checks them on every call regardless.
    staleTime: 5 * 60 * 1000,
    // 401 sends the person to sign in (see providers.tsx); retrying would only delay that.
    retry: false,
  });
}
