"use client";

import { useQuery } from "@tanstack/react-query";

import { getKnowledgeSources, getKnowledgeSummary } from "@/services/knowledge";

export function useKnowledgeSources() {
  return useQuery({ queryKey: ["knowledge", "sources"], queryFn: getKnowledgeSources });
}

export function useKnowledgeSummary() {
  return useQuery({ queryKey: ["knowledge", "summary"], queryFn: getKnowledgeSummary });
}
