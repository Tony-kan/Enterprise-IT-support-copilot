import { KNOWLEDGE_SOURCES, KNOWLEDGE_SUMMARY } from "@/mocks/knowledge";
import type { KnowledgeSource, KnowledgeSummary } from "@/types";

/** Knowledge sources Copilot may answer from. Sample data. */
export async function getKnowledgeSources(): Promise<KnowledgeSource[]> {
  return KNOWLEDGE_SOURCES;
}

export async function getKnowledgeSummary(): Promise<KnowledgeSummary> {
  return KNOWLEDGE_SUMMARY;
}
