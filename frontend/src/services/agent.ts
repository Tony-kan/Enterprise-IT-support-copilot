import { api } from "@/lib/api";
import * as agent from "@/lib/api/agent";

/* Conversations with Copilot, answered from approved documents (roadmap step 6). */

export const listConversations = () => agent.listConversations(api);
export const getConversation = (id: string) => agent.getConversation(api, id);
export const startConversation = (question: string) => agent.startConversation(api, question);
export const askFollowUp = (id: string, question: string) => agent.askFollowUp(api, id, question);
export const reportStep = (id: string, step: number, result: agent.StepResult) =>
  agent.reportStep(api, id, step, result);
