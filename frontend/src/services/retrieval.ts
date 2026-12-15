import { api } from "@/lib/api";
import { searchKnowledge as search } from "@/lib/api/retrieval";

/* Keyword search, from the backend (roadmap step 4). */

export const searchKnowledge = (query: string) => search(api, query);
