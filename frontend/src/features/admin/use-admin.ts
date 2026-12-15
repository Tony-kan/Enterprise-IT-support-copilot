"use client";

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { AuditArea, CategoryChange, PeopleQuery, TeamChange } from "@/lib/api/admin";
import {
  createCategory,
  createTeam,
  getSystem,
  listAudit,
  listCategories,
  listDepartments,
  listPeople,
  listTeams,
  updateCategory,
  updateTeam,
} from "@/services/admin";

/** Every administration query sits under this key. */
export const ADMIN_KEY = ["admin"] as const;
/** Teams and categories also feed triage's choices. */
const TICKET_OPTIONS_KEY = ["tickets", "options"] as const;

export function useTeams() {
  return useQuery({ queryKey: [...ADMIN_KEY, "teams"], queryFn: listTeams });
}

export function useCategories() {
  return useQuery({ queryKey: [...ADMIN_KEY, "categories"], queryFn: listCategories });
}

export function usePeople(query: PeopleQuery) {
  return useQuery({
    queryKey: [...ADMIN_KEY, "people", query],
    queryFn: () => listPeople(query),
    // Keep the last page on screen while the next search loads.
    placeholderData: keepPreviousData,
  });
}

export function useDepartments() {
  return useQuery({ queryKey: [...ADMIN_KEY, "departments"], queryFn: listDepartments });
}

export function useAuditLog(area: AuditArea | "") {
  return useInfiniteQuery({
    queryKey: [...ADMIN_KEY, "audit", area],
    queryFn: ({ pageParam }) => listAudit({ area, before: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
  });
}

export function useSystem() {
  return useQuery({ queryKey: [...ADMIN_KEY, "system"], queryFn: getSystem });
}

/**
 * Changes to teams and categories refresh administration and triage's
 * choices when they settle, failed or not, so the screen shows what the
 * server holds. One invalidation per key: a second would cancel the first's
 * refetch.
 */
function useOrganisationWrite<Input, Output>(write: (input: Input) => Promise<Output>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ADMIN_KEY }),
        queryClient.invalidateQueries({ queryKey: TICKET_OPTIONS_KEY }),
      ]),
  });
}

export const useCreateTeam = () => useOrganisationWrite((name: string) => createTeam(name));
export const useUpdateTeam = () =>
  useOrganisationWrite(({ id, change }: { id: string; change: TeamChange }) => updateTeam(id, change));
export const useCreateCategory = () =>
  useOrganisationWrite(({ name, defaultTeamId }: { name: string; defaultTeamId: string | null }) =>
    createCategory(name, defaultTeamId),
  );
export const useUpdateCategory = () =>
  useOrganisationWrite(({ id, change }: { id: string; change: CategoryChange }) => updateCategory(id, change));
