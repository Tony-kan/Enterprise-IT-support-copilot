/** Where a user lands after signing in when nothing else is asked for. */
export const DEFAULT_RETURN_TO = "/chat";

/** The product's own sign-in page, which leads to the identity provider. */
export const SIGN_IN_PATH = "/sign-in";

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
  const base = "http://itsc.invalid";
  const url = new URL(value, base);
  if (url.origin !== base || url.pathname.startsWith("/auth/") || url.pathname === SIGN_IN_PATH) {
    return DEFAULT_RETURN_TO;
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

/** The route that starts sign-in at the identity provider, returning to `path` afterwards. */
export function signInHref(path: string): string {
  return `/auth/login?returnTo=${encodeURIComponent(path)}`;
}

/** The product's sign-in page, optionally explaining a failure and keeping where to return to. */
export function signInPageHref({ returnTo, error }: { returnTo?: string; error?: string } = {}): string {
  const params = new URLSearchParams();
  if (error) params.set("error", error);
  if (returnTo && returnTo !== DEFAULT_RETURN_TO) params.set("returnTo", returnTo);
  const query = params.toString();
  return query ? `${SIGN_IN_PATH}?${query}` : SIGN_IN_PATH;
}
