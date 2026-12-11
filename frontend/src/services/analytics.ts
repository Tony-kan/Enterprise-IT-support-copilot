import { ANALYTICS } from "@/mocks/analytics";
import type { Analytics } from "@/types";

/** Support analytics and evaluation runs. Sample data, not measurements. */
export async function getAnalytics(): Promise<Analytics> {
  return ANALYTICS;
}
