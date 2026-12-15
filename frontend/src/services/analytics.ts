import { api } from "@/lib/api";
import * as admin from "@/lib/api/admin";

/** Support analytics and recorded evaluations, counted by the backend (roadmap step 10). */
export const getAnalytics = (days: admin.AnalyticsWindow) => admin.getAnalytics(api, days);
