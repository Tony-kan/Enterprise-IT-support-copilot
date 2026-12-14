"use client";

import { useSearchParams } from "next/navigation";

import { signInFailureText } from "./sign-in-failures";

export function SignInFailure() {
  const reason = useSearchParams().get("reason");
  return (
    <p role="alert" className="text-[15px] text-muted-foreground">
      {signInFailureText(reason)}
    </p>
  );
}
