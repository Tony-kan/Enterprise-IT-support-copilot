/** What went wrong, by the `error` the sign-in routes redirect to /auth/error with (login-flow.ts). */
export const SIGN_IN_FAILURES = {
  expired: "Signing in took too long, or was started in another tab. Try again.",
  denied: "Sign-in was cancelled, or your organization’s sign-in service did not let you in.",
  unavailable: "Your organization’s sign-in service could not be reached. Try again in a moment.",
  failed: "Something went wrong while signing you in. Try again.",
} as const;

export function signInFailureText(reason: string | null): string {
  return reason !== null && Object.hasOwn(SIGN_IN_FAILURES, reason)
    ? SIGN_IN_FAILURES[reason as keyof typeof SIGN_IN_FAILURES]
    : SIGN_IN_FAILURES.failed;
}
