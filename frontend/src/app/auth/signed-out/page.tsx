import type { Metadata } from "next";

import { AuthLayout } from "@/components/auth/auth-layout";
import { ContinueToSignInFallback } from "@/components/auth/continue-to-sign-in";

export const metadata: Metadata = { title: "Signed out" };

export default function Page() {
  return (
    <AuthLayout>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">You’ve signed out</h1>
        <p className="text-[15px] text-muted-foreground">
          Your IT Support Copilot session has ended, and so has your session with your organization’s sign-in page.
        </p>
      </div>
      <ContinueToSignInFallback label="Sign in again" />
    </AuthLayout>
  );
}
