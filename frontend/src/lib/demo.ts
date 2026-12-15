/**
 * Prototype demo mode: on in development builds, or anywhere with ?demo=1.
 * It prefills sample input in the new-ticket form.
 */
export function isDemoMode(demoParam: string | null): boolean {
  return process.env.NODE_ENV !== "production" || demoParam === "1";
}
