"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { AssignedFilter, NewTicket, StateFilter, TicketChanges, TicketDetail } from "@/lib/api/tickets";
import {
  addComment,
  closeTicket,
  escalateTicket,
  getMyTickets,
  getQueue,
  getTicket,
  getTicketOptions,
  raiseTicket,
  updateTicket,
} from "@/services/tickets";

/** Every ticket query sits under this key, so one invalidation refreshes lists and details. */
export const TICKETS_KEY = ["tickets"] as const;

export function useMyTickets() {
  return useQuery({ queryKey: [...TICKETS_KEY, "mine"], queryFn: () => getMyTickets("all") });
}

export function useQueue(filters: { state: StateFilter; assigned: AssignedFilter }) {
  return useQuery({ queryKey: [...TICKETS_KEY, "queue", filters], queryFn: () => getQueue(filters) });
}

export function useTicket(ref: string | null) {
  return useQuery({
    queryKey: [...TICKETS_KEY, "detail", ref],
    queryFn: () => getTicket(ref as string),
    // No ticket selected, no request.
    enabled: ref !== null,
  });
}

export function useTicketOptions(enabled: boolean) {
  return useQuery({ queryKey: [...TICKETS_KEY, "options"], queryFn: getTicketOptions, enabled, staleTime: 5 * 60_000 });
}

/**
 * Writes refresh every ticket query when they settle, failed or not, so the
 * screen shows what the server actually holds (error-handling rules).
 */
function useTicketWrite<Input>(write: (input: Input) => Promise<TicketDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSettled: () => queryClient.invalidateQueries({ queryKey: TICKETS_KEY }),
  });
}

export const useRaiseTicket = () => useTicketWrite((ticket: NewTicket) => raiseTicket(ticket));
export const useAddComment = (ref: string) =>
  useTicketWrite((comment: { body: string; internal?: boolean }) => addComment(ref, comment));
export const useCloseTicket = (ref: string) => useTicketWrite(() => closeTicket(ref));
export const useUpdateTicket = (ref: string) => useTicketWrite((changes: TicketChanges) => updateTicket(ref, changes));
export const useEscalateTicket = (ref: string) =>
  useTicketWrite((escalation: { teamId: string; note: string }) => escalateTicket(ref, escalation));
