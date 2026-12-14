/** Where a user lands after signing in when nothing else is asked for. */
export const DEFAULT_RETURN_TO = "/chat";

/**
 * A same-site path to send the user to after sign-in, or the default.
 *
 * The value comes from the query string, so it is untrusted: anything that
 * could leave this site (`https://evil.test`, `//evil.test`, `/\evil.test`) or
 * loop back into sign-in is replaced, so sign-in cannot become an open redirect.
 */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return DEFAULT_RETURN_TO;
  }
  // Control characters can be stripped by browsers, turning "/\t/x" into "//x".
  if (/[\u0000-\u001f\u007f]/.test(value)) return DEFAULT_RETURN_TO;
  const base = "http://relay.invalid";
  const url = new URL(value, base);
  if (url.origin !== base || url.pathname.startsWith("/auth/")) return DEFAULT_RETURN_TO;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The sign-in route, returning to `path` afterwards. */
export function signInHref(path: string): string {
  return `/auth/login?returnTo=${encodeURIComponent(path)}`;
}
