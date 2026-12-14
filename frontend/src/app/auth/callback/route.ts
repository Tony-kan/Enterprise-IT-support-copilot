import type { NextRequest } from "next/server";

import { finishSignIn } from "@/lib/auth/login-flow";

export function GET(request: NextRequest) {
  return finishSignIn(request);
}
