import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/lib/auth/cookie-names";
import { signInHref } from "@/lib/auth/return-to";

/**
 * Sends people without a session cookie straight to sign-in at the identity
 * provider (whose page carries the product's design locally, see
 * infrastructure/keycloak/themes), remembering where they were going.
 *
 * This is the optimistic check the Next.js guides describe: it only looks for
 * the cookie. Whether the session is still valid is decided when the page
 * calls the API, where the backend validates the token (a 401 there also sends
 * the person to sign in). It enforces nothing on its own.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(signInHref(`${pathname}${search}`), request.url));
}

export const config = {
  // Everything except the sign-in routes and pages, the API proxy (which
  // answers 401 in problem+json rather than redirecting) and static assets.
  // Keep /api/ out: Next.js buffers request bodies for routes proxy runs on
  // and cuts them at 10 MB, which would truncate document uploads.
  matcher: ["/((?!auth/|api/|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|woff2?)$).*)"],
};
