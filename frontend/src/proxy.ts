import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/lib/auth/cookie-names";
import { signInPageHref } from "@/lib/auth/return-to";

/**
 * Sends people without a session cookie to Copilot's sign-in page before a page
 * renders, remembering where they were going.
 *
 * This is the optimistic check the Next.js guides describe: it only looks for
 * the cookie. Whether the session is still valid is decided when the page
 * calls the API, where the backend validates the token (a 401 there also sends
 * the person to sign in). It enforces nothing on its own.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(signInPageHref({ returnTo: `${pathname}${search}` }), request.url));
}

export const config = {
  // Everything except the sign-in page and routes, the API proxy (which
  // answers 401 in problem+json rather than redirecting) and static assets.
  matcher: ["/((?!sign-in$|auth/|api/|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|woff2?)$).*)"],
};
