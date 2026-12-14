import type { Metadata } from "next";

import { AuthPanel } from "../auth-panel";

export const metadata: Metadata = { title: "Signed out" };

export default function Page() {
  return (
    <AuthPanel title="You’ve signed out">
      <p className="text-[15px] text-muted-foreground">
        Your Relay session has ended. Sign in again to get IT help or pick up where you left off.
      </p>
    </AuthPanel>
  );
}
