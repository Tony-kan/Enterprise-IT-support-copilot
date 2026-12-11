/**
 * Prototype demo mode: on in development builds, or anywhere with ?demo=1.
 * It shows the chat's scenario switcher and prefills sample input.
 */
export function isDemoMode(demoParam: string | null): boolean {
  return process.env.NODE_ENV !== "production" || demoParam === "1";
}
