"use client";

import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Conversation, StepResult } from "@/lib/api/agent";
import { askFollowUp, getConversation, listConversations, reportStep, startConversation } from "@/services/agent";

const conversationKey = (id: string) => ["agent", "conversation", id] as const;
const LIST_KEY = ["agent", "conversations"] as const;

/** One of the person's conversations, or nothing to load when none is open. */
export function useConversation(id: string | null) {
  return useQuery({
    queryKey: conversationKey(id ?? ""),
    queryFn: id ? () => getConversation(id) : skipToken,
  });
}

/** The person's recent conversations, most recent first. */
export function useConversations() {
  return useQuery({ queryKey: LIST_KEY, queryFn: listConversations });
}

/** What the person sends: a typed question, or whether the waiting step worked. */
export type Sent =
  | { conversationId: string | null; question: string }
  | { conversationId: string; step: number; result: StepResult };

function send(sent: Sent): Promise<Conversation> {
  if ("result" in sent) return reportStep(sent.conversationId, sent.step, sent.result);
  return sent.conversationId ? askFollowUp(sent.conversationId, sent.question) : startConversation(sent.question);
}

/**
 * Send a question or a step result: the first question starts a
 * conversation. The reply comes back with the whole conversation, which
 * replaces the cached one.
 */
export function useAsk() {
  const client = useQueryClient();
  return useMutation<Conversation, Error, Sent>({
    mutationFn: send,
    onSuccess: (conversation) => {
      client.setQueryData(conversationKey(conversation.id), conversation);
    },
    onError: (_error, { conversationId }) => {
      // The question may have been stored before the request failed: show
      // what the server holds rather than what this screen assumed.
      if (conversationId) void client.invalidateQueries({ queryKey: conversationKey(conversationId) });
    },
    onSettled: () => void client.invalidateQueries({ queryKey: LIST_KEY }),
  });
}
