"use client";

import { useQuery } from "@tanstack/react-query";

import { getTickets } from "@/services/tickets";

export function useTickets() {
  return useQuery({ queryKey: ["tickets"], queryFn: getTickets });
}
