import { ApiError } from "@/lib/api/errors";

import { signInHref } from "./return-to";

/** True when the API says the person is not (or no longer) signed in. */
export function isSignedOutError(error: unknown): boolean {
  return error instanceof ApiError && error.kind === "http" && error.status === 401;
}

/** Leave for sign-in, coming back to the current page afterwards. */
export function redirectToSignIn(location: Pick<Location, "pathname" | "search" | "assign"> = window.location) {
  location.assign(signInHref(`${location.pathname}${location.search}`));
}
