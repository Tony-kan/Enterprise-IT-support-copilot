import { api } from "@/lib/api";
import { searchKnowledge as search } from "@/lib/api/retrieval";

/* Search by keyword and meaning, from the backend (roadmap steps 4 and 5). */

export const searchKnowledge = (query: string) => search(api, query);
