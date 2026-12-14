import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthLayout } from "@/components/auth/auth-layout";
import { ContinueToSignIn, ContinueToSignInFallback } from "@/components/auth/continue-to-sign-in";
import { ORGANIZATION } from "@/mocks/organization";

export const metadata: Metadata = { title: "Sign in" };

/** The product's sign-in page. The password and MFA are entered at the organization's identity provider. */
export default function SignInPage() {
  return (
    <AuthLayout>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">Sign in</h1>
        <p className="text-[15px] text-muted-foreground">
          Use your {ORGANIZATION.shortName} work account. Your organization’s sign-in page checks your
          password and MFA; IT Support Copilot never sees them.
        </p>
      </div>
      {/* The error and return path come from the query string, read at request time. */}
      <Suspense fallback={<ContinueToSignInFallback />}>
        <ContinueToSignIn />
      </Suspense>
      <p className="text-[13px] text-muted-foreground">
        Can’t sign in, or locked out of MFA? Contact the IT service desk. IT Support Copilot can’t reset passwords or
        MFA for you.
      </p>
    </AuthLayout>
  );
}
