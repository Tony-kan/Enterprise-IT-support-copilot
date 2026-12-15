import { api } from "@/lib/api";
import * as investigations from "@/lib/api/investigations";

/* Copilot's investigations of tickets, for IT (roadmap step 9). */

export const listInvestigations = (ref: string) => investigations.listInvestigations(api, ref);
export const investigate = (ref: string, focus: string) => investigations.investigate(api, ref, focus);
export const recordVerdict = (ref: string, id: string, verdict: investigations.Verdict) =>
  investigations.recordVerdict(api, ref, id, verdict);
