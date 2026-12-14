import type { Metadata } from "next";
import { Suspense } from "react";

import { AuthPanel } from "../auth-panel";
import { SignInFailure } from "./sign-in-failure";
import { signInFailureText } from "./sign-in-failures";

export const metadata: Metadata = { title: "Sign-in failed" };

export default function Page() {
  return (
    <AuthPanel title="We couldn’t sign you in">
      {/* The reason is in the query string, read at request time. */}
      <Suspense fallback={<p className="text-[15px] text-muted-foreground">{signInFailureText(null)}</p>}>
        <SignInFailure />
      </Suspense>
    </AuthPanel>
  );
}
