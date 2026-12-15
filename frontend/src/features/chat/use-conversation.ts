"use client";

import { skipToken, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { Conversation } from "@/lib/api/agent";
import { askFollowUp, getConversation, listConversations, startConversation } from "@/services/agent";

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

export type Question = { conversationId: string | null; question: string };

/**
 * Ask a question: the first one starts a conversation. The reply comes back
 * with the whole conversation, which replaces the cached one.
 */
export function useAsk() {
  const client = useQueryClient();
  return useMutation<Conversation, Error, Question>({
    mutationFn: ({ conversationId, question }) =>
      conversationId ? askFollowUp(conversationId, question) : startConversation(question),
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
