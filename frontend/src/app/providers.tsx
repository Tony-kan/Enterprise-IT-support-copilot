"use client";

import type { ReactNode } from "react";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";

import { TooltipProvider } from "@/components/ui/tooltip";
import { isSignedOutError, redirectToSignIn } from "@/lib/auth/sign-in";

let browserQueryClient: QueryClient | undefined;

/** Any API call answered 401 means the session has ended: go and sign in again. */
function onApiError(error: unknown) {
  if (isSignedOutError(error)) redirectToSignIn();
}

function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: onApiError }),
    mutationCache: new MutationCache({ onError: onApiError }),
  });
}

function getQueryClient() {
  // A fresh client per server render keeps requests isolated from each other;
  // the browser reuses one client so its cache survives re-renders.
  if (typeof window === "undefined") return createQueryClient();
  browserQueryClient ??= createQueryClient();
  return browserQueryClient;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      {/* "user" turns Motion's transform and layout animations off when the
          operating system asks for reduced motion. */}
      <MotionConfig reducedMotion="user">
        <TooltipProvider>{children}</TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
