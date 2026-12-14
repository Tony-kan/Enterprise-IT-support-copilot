import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthLayout } from "@/components/auth/auth-layout";
import { ContinueToSignIn, ContinueToSignInFallback } from "@/components/auth/continue-to-sign-in";

export const metadata: Metadata = { title: "Sign-in failed" };

/** Where a failed sign-in lands (login-flow.ts), with the reason and a way back. */
export default function Page() {
  return (
    <AuthLayout>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">We couldn’t sign you in</h1>
        <p className="text-[15px] text-muted-foreground">
          Your password and MFA are checked by your organization’s sign-in page, never by IT Support
          Copilot.
        </p>
      </div>
      {/* The reason and return path come from the query string, read at request time. */}
      <Suspense fallback={<ContinueToSignInFallback />}>
        <ContinueToSignIn />
      </Suspense>
      <p className="text-[13px] text-muted-foreground">
        Locked out, or lost your MFA device? Contact the IT service desk.
      </p>
    </AuthLayout>
  );
}
