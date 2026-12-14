"use client";

import { CircleAlert, KeyRound, LoaderCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { safeReturnTo, signInHref } from "@/lib/auth/return-to";
import { signInFailureText } from "@/lib/auth/sign-in-failures";
import { cn } from "@/lib/utils";

/**
 * The sign-in action: an explanation when the last attempt failed, and the
 * button that leads to the organization's identity provider. It is a link,
 * not a form: /auth/login is a route handler that redirects there.
 */
export function ContinueToSignIn({ label = "Continue with your work account" }: { label?: string }) {
  const params = useSearchParams();
  const [leaving, setLeaving] = useState(false);
  const error = params.get("error");
  const href = signInHref(safeReturnTo(params.get("returnTo")));

  return (
    <div className="flex flex-col gap-3">
      {error !== null && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-danger-ink/30 bg-danger-soft p-3 text-[15px] text-danger-ink"
        >
          <CircleAlert aria-hidden size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          {signInFailureText(error)}
        </p>
      )}
      <a
        href={href}
        onClick={() => setLeaving(true)}
        aria-disabled={leaving || undefined}
        className={cn(buttonVariants({ variant: "dark", size: "touch" }), "w-full", leaving && "pointer-events-none opacity-80")}
      >
        {leaving ? <LoaderCircle aria-hidden className="animate-spin" /> : <KeyRound aria-hidden />}
        {leaving ? "Taking you to sign in…" : label}
      </a>
    </div>
  );
}

/** Shown while the search params are read; the same button, without the error. */
export function ContinueToSignInFallback({ label = "Continue with your work account" }: { label?: string }) {
  return (
    <a href={signInHref(safeReturnTo(null))} className={cn(buttonVariants({ variant: "dark", size: "touch" }), "w-full")}>
      <KeyRound aria-hidden />
      {label}
    </a>
  );
}
