import type { NextRequest } from "next/server";

import { forwardToBackend } from "@/lib/auth/backend-proxy";

/** Every API call from the browser comes through here (docs/adr/0011). */
async function handle(request: NextRequest, ctx: RouteContext<"/api/v1/[...path]">) {
  const { path } = await ctx.params;
  return forwardToBackend(request, path);
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
