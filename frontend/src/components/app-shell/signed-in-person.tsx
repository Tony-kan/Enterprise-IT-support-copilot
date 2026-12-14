"use client";

import { LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentUser } from "@/features/identity/use-current-user";
import { primaryRoleLabel } from "@/lib/roles";
import type { Person } from "@/types";

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2);
}

/** Avatar, name and role. Collapses to the avatar in icon mode. */
export function PersonCard({ person }: { person: Person }) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-1 py-1 group-data-[collapsible=icon]:px-0">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-avatar text-[13px] font-semibold text-ink-2 group-data-[collapsible=icon]:size-8"
      >
        {initials(person.name)}
      </span>
      <div className="min-w-0 group-data-[collapsible=icon]:hidden">
        <p className="truncate text-[15px] font-semibold text-ink">{person.name}</p>
        <p className="text-[13px] leading-snug text-muted-foreground">{person.role}</p>
      </div>
    </div>
  );
}

/** "IT technician · Information Technology", or whichever parts are known. */
export function personSubtitle(roles: Parameters<typeof primaryRoleLabel>[0], department: string | null) {
  return [primaryRoleLabel(roles) ?? "No Relay role", department].filter(Boolean).join(" · ");
}

/** A form, so signing out is a POST the browser follows to the identity provider. */
function SignOutButton() {
  return (
    <form action="/auth/logout" method="post" className="group-data-[collapsible=icon]:hidden">
      <Button type="submit" variant="ghost" size="icon-touch" aria-label="Sign out" title="Sign out">
        <LogOut aria-hidden />
      </Button>
    </form>
  );
}

/** Who is signed in, from the backend, with a way to sign out. */
export function SignedInPerson() {
  const user = useCurrentUser();

  if (user.isPending) {
    return (
      <div role="status" className="flex items-center gap-3 px-1 py-1">
        <span className="sr-only">Loading your profile</span>
        <Skeleton className="size-9 rounded-full bg-line-soft" />
        <Skeleton className="h-4 w-28 bg-line-soft group-data-[collapsible=icon]:hidden" />
      </div>
    );
  }
  if (user.isError) {
    // The page content shows the failure with a retry (AreaGate); here it
    // only must not pretend someone is signed in.
    return (
      <div className="flex items-center justify-between gap-2">
        <p className="px-1 text-[13px] text-muted-foreground group-data-[collapsible=icon]:hidden">
          Profile unavailable
        </p>
        <SignOutButton />
      </div>
    );
  }
  const person: Person = {
    name: user.data.displayName,
    role: personSubtitle(user.data.roles, user.data.department?.name ?? null),
  };
  return (
    <div className="flex items-center justify-between gap-1">
      <PersonCard person={person} />
      <SignOutButton />
    </div>
  );
}
