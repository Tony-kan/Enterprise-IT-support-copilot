import { TICKETS } from "@/mocks/tickets";
import type { Ticket } from "@/types";

/** The signed-in employee's tickets. Sample data. */
export async function getTickets(): Promise<Ticket[]> {
  return TICKETS;
}
