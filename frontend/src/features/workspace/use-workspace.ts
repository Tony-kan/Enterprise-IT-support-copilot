"use client";

import { useQuery } from "@tanstack/react-query";

import { getIncident, getQueue } from "@/services/incidents";

export function useQueue() {
  return useQuery({ queryKey: ["queue"], queryFn: getQueue });
}

export function useIncident(id: string) {
  return useQuery({ queryKey: ["incident", id], queryFn: () => getIncident(id) });
}
