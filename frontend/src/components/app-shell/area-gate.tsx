"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { PageHeader } from "@/components/common/page-header";
import { buttonVariants } from "@/components/ui/button";
import { useCurrentUser } from "@/features/identity/use-current-user";
import { isSignedOutError } from "@/lib/auth/sign-in";
import { areaByHref, areasFor, canUseArea } from "@/lib/navigation";

/**
 * Shows a page only to people whose roles include its area. Presentation only:
 * the backend refuses the area's API calls to everyone else.
 *
 * Each page wraps its own content in the gate, naming its area. Layouts always
 * render their children, so Next.js can validate every segment for instant
 * navigation (node_modules/next/dist/docs/messages/instant-unrendered-segment.md).
 *
 * The person's profile has three outcomes, and each renders differently:
 * loading, failed (with a retry, never read as "no access"), and loaded.
 */
export function AreaGate({ children, areaHref }: { children: ReactNode; areaHref: string }) {
  const user = useCurrentUser();

  if (user.isPending) return <LoadingBlock label="Loading your profile" />;

  if (user.isError) {
    if (isSignedOutError(user.error)) {
      // providers.tsx is already sending the browser to sign in.
      return (
        <p role="status" className="text-[15px] text-muted-foreground">
          Your session has ended. Taking you to sign in…
        </p>
      );
    }
    return (
      <LoadError onRetry={() => void user.refetch()} retrying={user.isFetching}>
        We couldn’t load your profile, so IT Support Copilot can’t tell which areas you can use. {user.error.message}
      </LoadError>
    );
  }

  const allowed = areasFor(user.data.roles);
  if (allowed.length === 0) {
    return (
      <NoAccess title="Your account doesn’t have access to IT Support Copilot yet">
        You’re signed in as {user.data.displayName}, but your organization hasn’t given you an IT
        Support Copilot role. Ask your IT service desk to add one.
      </NoAccess>
    );
  }

  const area = areaByHref(areaHref);
  if (!canUseArea(area, user.data.roles)) {
    const home = allowed[0];
    return (
      <NoAccess
        title={`You don’t have access to ${area.title}`}
        action={
          <Link href={home.href} className={buttonVariants({ variant: "dark", size: "touch" })}>
            Go to {home.title}
          </Link>
        }
      >
        Your role doesn’t include this area. If you need it for your work, ask your IT service desk.
      </NoAccess>
    );
  }

  return children;
}

function NoAccess({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex max-w-2xl flex-col items-start gap-5">
      <PageHeader title={title} subtitle={children} />
      {action}
    </div>
  );
}
