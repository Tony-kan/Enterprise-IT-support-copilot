"use client";

import { useDeferredValue, useId, useState } from "react";

import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { DIVIDER_LIST, GROUP_LABEL } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import { relativeTime } from "@/features/tickets/ticket-text";
import { ROLE_LABELS, ROLES, type Role } from "@/lib/roles";

import { roleLabel } from "./admin-text";
import { useDepartments, usePeople } from "./use-admin";

const FIELD = "min-h-11 rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink";
const PAGE = 50;

/** Everyone who has signed in, and the departments they are in. Read only: the sign-in provider owns both. */
export function PeoplePanel() {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<Role | "">("");
  const [offset, setOffset] = useState(0);
  // Typing does not send a request per keystroke while the last one is pending.
  const query = useDeferredValue(search);
  const people = usePeople({ query, role, limit: PAGE, offset });
  const departments = useDepartments();
  const searchId = useId();
  const roleId = useId();

  return (
    <div className="flex flex-wrap gap-x-12 gap-y-10">
      <section aria-labelledby="people-heading" className="flex min-w-0 flex-[2_1_480px] flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="people-heading" className="text-lg font-bold text-ink">
            People
          </h2>
          <p className="text-[15px] text-muted-foreground">
            Everyone who has signed in, with their department and roles as of their last sign-in. They are managed in the
            organization’s sign-in provider and change here when the person next signs in.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={searchId} className="text-[15px] font-semibold text-ink">
              Search
            </label>
            <input
              id={searchId}
              type="search"
              className={FIELD}
              placeholder="Name, username or email"
              value={search}
              maxLength={100}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={roleId} className="text-[15px] font-semibold text-ink">
              Role
            </label>
            <select
              id={roleId}
              className={FIELD}
              value={role}
              onChange={(event) => {
                setRole(event.target.value as Role | "");
                setOffset(0);
              }}
            >
              <option value="">Any role</option>
              {ROLES.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {people.isPending ? (
          <LoadingBlock label="Loading people" />
        ) : people.isError ? (
          <LoadError onRetry={() => void people.refetch()} retrying={people.isFetching}>
            People could not be loaded.
          </LoadError>
        ) : people.data.people.length === 0 ? (
          <p className="text-[15px] text-muted-foreground">
            {query || role ? "No one matches." : "No one has signed in yet."}
          </p>
        ) : (
          <>
            <ul className={DIVIDER_LIST} aria-busy={people.isPlaceholderData}>
              {people.data.people.map((person) => (
                <li key={person.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="text-base font-semibold text-ink">{person.displayName}</span>
                    <span className="text-[15px] break-all text-muted-foreground">
                      {person.username}
                      {person.email && ` · ${person.email}`}
                    </span>
                    <span className="text-[15px] text-ink-2">
                      {person.department ?? "No department"} ·{" "}
                      {person.roles.length ? person.roles.map(roleLabel).join(", ") : "No roles"}
                    </span>
                  </div>
                  <span className="text-sm text-muted-foreground">Last seen {relativeTime(person.lastSeenAt)}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted-foreground" aria-live="polite">
                {offset + 1}–{offset + people.data.people.length} of {people.data.total}
              </p>
              {offset > 0 && (
                <Button variant="secondaryOutline" size="touch" onClick={() => setOffset(Math.max(0, offset - PAGE))}>
                  Previous
                </Button>
              )}
              {offset + PAGE < people.data.total && (
                <Button variant="secondaryOutline" size="touch" onClick={() => setOffset(offset + PAGE)}>
                  Next
                </Button>
              )}
            </div>
          </>
        )}
      </section>

      <section aria-labelledby="departments-heading" className="flex min-w-0 flex-[1_1_240px] flex-col gap-3">
        <h2 id="departments-heading" className="text-lg font-bold text-ink">
          Departments
        </h2>
        {departments.isPending ? (
          <LoadingBlock label="Loading departments" />
        ) : departments.isError ? (
          <LoadError onRetry={() => void departments.refetch()} retrying={departments.isFetching}>
            Departments could not be loaded.
          </LoadError>
        ) : departments.data.length === 0 ? (
          <p className="text-[15px] text-muted-foreground">None yet: departments appear as people sign in.</p>
        ) : (
          <ul className={DIVIDER_LIST}>
            {departments.data.map((department) => (
              <li key={department.id} className="flex items-baseline justify-between gap-4">
                <span className="text-[15px] text-ink">{department.name}</span>
                <span className={`${GROUP_LABEL} tabular-nums`}>
                  {department.people === 1 ? "1 person" : `${department.people} people`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
