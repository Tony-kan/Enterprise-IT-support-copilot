"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Investigation, Verdict } from "@/lib/api/investigations";
import { investigate, listInvestigations, recordVerdict } from "@/services/investigations";

/** Every investigation query sits under this key, one entry per ticket. */
export const INVESTIGATIONS_KEY = ["investigations"] as const;

const keyFor = (ref: string) => [...INVESTIGATIONS_KEY, ref] as const;

/** The caller's latest investigations of a ticket, newest first. */
export function useInvestigations(ref: string) {
  return useQuery({ queryKey: keyFor(ref), queryFn: () => listInvestigations(ref) });
}

/**
 * Writes put the server's answer in the cache at once, and refresh the list
 * when they settle, failed or not, so the screen shows what the server holds.
 */
function useInvestigationWrite<Input>(ref: string, write: (input: Input) => Promise<Investigation>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    // A new investigation goes first; a changed one stays where it was.
    onSuccess: (saved) =>
      queryClient.setQueryData<Investigation[]>(keyFor(ref), (current = []) =>
        current.some((investigation) => investigation.id === saved.id)
          ? current.map((investigation) => (investigation.id === saved.id ? saved : investigation))
          : [saved, ...current],
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keyFor(ref) }),
  });
}

export const useInvestigate = (ref: string) => useInvestigationWrite(ref, (focus: string) => investigate(ref, focus));

export const useRecordVerdict = (ref: string) =>
  useInvestigationWrite(ref, ({ id, verdict }: { id: string; verdict: Verdict }) => recordVerdict(ref, id, verdict));
