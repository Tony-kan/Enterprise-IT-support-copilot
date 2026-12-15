import { api } from "@/lib/api";
import * as tickets from "@/lib/api/tickets";

/*
 * Tickets, from the backend (roadmap step 2). Screens call these; they do not
 * know where the data comes from.
 */

export const getMyTickets = (state?: tickets.StateFilter) => tickets.getMyTickets(api, state);
export const getQueue = (filters?: Parameters<typeof tickets.getQueue>[1]) => tickets.getQueue(api, filters);
export const getTicket = (ref: string) => tickets.getTicket(api, ref);
export const raiseTicket = (ticket: tickets.NewTicket) => tickets.raiseTicket(api, ticket);
export const addComment = (ref: string, comment: { body: string; internal?: boolean }) =>
  tickets.addComment(api, ref, comment);
export const closeTicket = (ref: string) => tickets.closeTicket(api, ref);
export const updateTicket = (ref: string, changes: tickets.TicketChanges) => tickets.updateTicket(api, ref, changes);
export const getTicketOptions = () => tickets.getTicketOptions(api);
export const escalateTicket = (ref: string, escalation: { teamId: string; note: string }) =>
  tickets.escalateTicket(api, ref, escalation);
