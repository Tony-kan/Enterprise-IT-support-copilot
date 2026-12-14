import type { NextRequest } from "next/server";

import { signOut } from "@/lib/auth/login-flow";

/** POST only: a link or image on another page cannot sign the user out. */
export function POST(request: NextRequest) {
  return signOut(request);
}
