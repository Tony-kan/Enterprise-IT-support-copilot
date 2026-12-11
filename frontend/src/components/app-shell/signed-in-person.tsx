"use client";

import { usePathname } from "next/navigation";

import { audienceForPath } from "@/lib/navigation";
import { EMPLOYEE, TECHNICIAN } from "@/mocks/organization";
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
    <div className="flex items-center gap-3 px-1 py-1 group-data-[collapsible=icon]:px-0">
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

/**
 * Who is signed in. Identity is not built yet, so the prototype shows a sample
 * employee on employee screens and a sample technician on IT screens.
 */
export function SignedInPerson() {
  const audience = audienceForPath(usePathname());
  if (audience === null) return null;
  return <PersonCard person={audience === "it" ? TECHNICIAN : EMPLOYEE} />;
}
