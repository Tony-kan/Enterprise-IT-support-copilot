"use client";

import { type FormEvent, useId, useState } from "react";

import { Pill } from "@/components/common/pill";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { DIVIDER_LIST } from "@/components/common/surfaces";
import { Button } from "@/components/ui/button";
import { type Category, NAME_MAX, NAME_MIN, type Team } from "@/lib/api/admin";

import {
  useCategories,
  useCreateCategory,
  useCreateTeam,
  useTeams,
  useUpdateCategory,
  useUpdateTeam,
} from "./use-admin";

const FIELD = "min-h-11 rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink";
const ERROR = "text-sm font-semibold text-danger-ink";

function validName(name: string) {
  const trimmed = name.trim();
  return trimmed.length >= NAME_MIN && trimmed.length <= NAME_MAX;
}

function openTickets(count: number) {
  return count === 1 ? "1 open ticket" : `${count} open tickets`;
}

/**
 * Support teams and ticket categories. Everyone allowed here reads them; only
 * IT administrators (`canEdit`) get the controls, and the API checks again.
 */
export function TeamsPanel({ canEdit }: { canEdit: boolean }) {
  const teams = useTeams();
  const categories = useCategories();

  return (
    <div className="flex flex-col gap-10">
      {!canEdit && (
        <p className="text-[15px] text-muted-foreground">Only IT administrators change teams and categories.</p>
      )}
      <section aria-labelledby="teams-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="teams-heading" className="text-lg font-bold text-ink">
            Support teams
          </h2>
          <p className="text-[15px] text-muted-foreground">
            Retiring a team keeps its tickets with it, but nothing new can be sent to it.
          </p>
        </div>
        {teams.isPending ? (
          <LoadingBlock label="Loading support teams" />
        ) : teams.isError ? (
          <LoadError onRetry={() => void teams.refetch()} retrying={teams.isFetching}>
            Support teams could not be loaded.
          </LoadError>
        ) : (
          <>
            {teams.data.length === 0 ? (
              <p className="text-[15px] text-muted-foreground">No support teams yet.</p>
            ) : (
              <ul className={DIVIDER_LIST}>
                {teams.data.map((team) => (
                  <TeamRow key={team.id} team={team} canEdit={canEdit} />
                ))}
              </ul>
            )}
            {canEdit && <NewTeamForm />}
          </>
        )}
      </section>

      <section aria-labelledby="categories-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="categories-heading" className="text-lg font-bold text-ink">
            Ticket categories
          </h2>
          <p className="text-[15px] text-muted-foreground">
            A category sends new tickets to its team. Changing the team affects new tickets only.
          </p>
        </div>
        {categories.isPending ? (
          <LoadingBlock label="Loading ticket categories" />
        ) : categories.isError ? (
          <LoadError onRetry={() => void categories.refetch()} retrying={categories.isFetching}>
            Ticket categories could not be loaded.
          </LoadError>
        ) : (
          <>
            {categories.data.length === 0 ? (
              <p className="text-[15px] text-muted-foreground">No ticket categories yet.</p>
            ) : (
              <ul className={DIVIDER_LIST}>
                {categories.data.map((category) => (
                  <CategoryRow key={category.id} category={category} teams={teams.data ?? null} canEdit={canEdit} />
                ))}
              </ul>
            )}
            {canEdit && <NewCategoryForm teams={teams.data ?? null} />}
          </>
        )}
      </section>
    </div>
  );
}

function TeamRow({ team, canEdit }: { team: Team; canEdit: boolean }) {
  const update = useUpdateTeam();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(team.name);
  const inputId = useId();
  const retired = team.retiredAt !== null;

  function rename(event: FormEvent) {
    event.preventDefault();
    if (!validName(name)) return;
    update.mutate({ id: team.id, change: { name: name.trim() } }, { onSuccess: () => setRenaming(false) });
  }

  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
            {team.name}
            {retired && <Pill tone="neutral">Retired</Pill>}
          </h3>
          <p className="text-[15px] text-muted-foreground">
            {openTickets(team.openTickets)}
            {team.categories.length > 0 && ` · receives ${team.categories.join(", ")}`}
          </p>
        </div>
        {canEdit && !renaming && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondaryOutline"
              size="touch"
              aria-label={`Rename ${team.name}`}
              onClick={() => setRenaming(true)}
            >
              Rename
            </Button>
            <Button
              variant="secondaryOutline"
              size="touch"
              disabled={update.isPending}
              aria-label={`${retired ? "Bring back" : "Retire"} ${team.name}`}
              onClick={() => update.mutate({ id: team.id, change: { retired: !retired } })}
            >
              {retired ? "Bring back" : "Retire"}
            </Button>
          </div>
        )}
      </div>
      {renaming && (
        <form onSubmit={rename} aria-label={`Rename ${team.name}`} className="flex flex-wrap items-end gap-2">
          <label htmlFor={inputId} className="sr-only">
            New name
          </label>
          <input
            id={inputId}
            className={FIELD}
            value={name}
            maxLength={NAME_MAX}
            onChange={(event) => setName(event.target.value)}
          />
          <Button type="submit" size="touch" disabled={update.isPending || !validName(name)}>
            Save
          </Button>
          <Button
            type="button"
            variant="ghostLink"
            className="text-base"
            onClick={() => {
              setRenaming(false);
              setName(team.name);
              update.reset();
            }}
          >
            Cancel
          </Button>
        </form>
      )}
      {update.isError && (
        <p role="alert" className={ERROR}>
          Not changed: {update.error.message}
        </p>
      )}
    </li>
  );
}

function TeamSelect({
  id,
  teams,
  value,
  onChange,
  current,
}: {
  id: string;
  teams: Team[] | null;
  value: string;
  onChange: (value: string) => void;
  /** Kept in the list even when retired, so the select can show what is set. */
  current?: string | null;
}) {
  return (
    <select id={id} className={FIELD} value={value} disabled={!teams} onChange={(event) => onChange(event.target.value)}>
      <option value="">No team: IT routes each ticket</option>
      {teams
        ?.filter((team) => team.retiredAt === null || team.id === current)
        .map((team) => (
          <option key={team.id} value={team.id}>
            {team.name}
            {team.retiredAt !== null ? " (retired)" : ""}
          </option>
        ))}
    </select>
  );
}

function CategoryRow({ category, teams, canEdit }: { category: Category; teams: Team[] | null; canEdit: boolean }) {
  const update = useUpdateCategory();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [teamId, setTeamId] = useState(category.defaultTeam?.id ?? "");
  const nameId = useId();
  const teamSelectId = useId();
  const retired = category.retiredAt !== null;

  function save(event: FormEvent) {
    event.preventDefault();
    if (!validName(name)) return;
    const change: { name?: string; defaultTeamId?: string | null } = {};
    if (name.trim() !== category.name) change.name = name.trim();
    if (teamId !== (category.defaultTeam?.id ?? "")) change.defaultTeamId = teamId || null;
    if (Object.keys(change).length === 0) {
      setEditing(false);
      return;
    }
    update.mutate({ id: category.id, change }, { onSuccess: () => setEditing(false) });
  }

  return (
    <li className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold text-ink">
            {category.name}
            {retired && <Pill tone="neutral">Retired</Pill>}
          </h3>
          <p className="text-[15px] text-muted-foreground">
            {category.defaultTeam ? `Goes to ${category.defaultTeam.name}` : "No team: IT routes each ticket"} ·{" "}
            {openTickets(category.openTickets)}
          </p>
        </div>
        {canEdit && !editing && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondaryOutline"
              size="touch"
              aria-label={`Edit ${category.name}`}
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
            <Button
              variant="secondaryOutline"
              size="touch"
              disabled={update.isPending}
              aria-label={`${retired ? "Bring back" : "Retire"} ${category.name}`}
              onClick={() => update.mutate({ id: category.id, change: { retired: !retired } })}
            >
              {retired ? "Bring back" : "Retire"}
            </Button>
          </div>
        )}
      </div>
      {editing && (
        <form onSubmit={save} aria-label={`Edit ${category.name}`} className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1">
            <label htmlFor={nameId} className="text-[15px] font-semibold text-ink">
              Name
            </label>
            <input
              id={nameId}
              className={FIELD}
              value={name}
              maxLength={NAME_MAX}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor={teamSelectId} className="text-[15px] font-semibold text-ink">
              Team
            </label>
            <TeamSelect
              id={teamSelectId}
              teams={teams}
              value={teamId}
              onChange={setTeamId}
              current={category.defaultTeam?.id}
            />
          </div>
          <Button type="submit" size="touch" disabled={update.isPending || !validName(name)}>
            Save
          </Button>
          <Button
            type="button"
            variant="ghostLink"
            className="text-base"
            onClick={() => {
              setEditing(false);
              setName(category.name);
              setTeamId(category.defaultTeam?.id ?? "");
              update.reset();
            }}
          >
            Cancel
          </Button>
        </form>
      )}
      {update.isError && (
        <p role="alert" className={ERROR}>
          Not changed: {update.error.message}
        </p>
      )}
    </li>
  );
}

function NewTeamForm() {
  const create = useCreateTeam();
  const [name, setName] = useState("");
  const id = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!validName(name)) return;
    create.mutate(name.trim(), { onSuccess: () => setName("") });
  }

  return (
    <form onSubmit={submit} aria-label="Add a support team" className="flex flex-col gap-2">
      <label htmlFor={id} className="text-[15px] font-semibold text-ink">
        New team
      </label>
      <div className="flex flex-wrap gap-2">
        <input id={id} className={FIELD} value={name} maxLength={NAME_MAX} onChange={(event) => setName(event.target.value)} />
        <Button type="submit" size="touch" disabled={create.isPending || !validName(name)}>
          {create.isPending ? "Adding…" : "Add team"}
        </Button>
      </div>
      {create.isError && (
        <p role="alert" className={ERROR}>
          Not added: {create.error.message}
        </p>
      )}
    </form>
  );
}

function NewCategoryForm({ teams }: { teams: Team[] | null }) {
  const create = useCreateCategory();
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState("");
  const nameId = useId();
  const teamSelectId = useId();

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!validName(name)) return;
    create.mutate(
      { name: name.trim(), defaultTeamId: teamId || null },
      {
        onSuccess: () => {
          setName("");
          setTeamId("");
        },
      },
    );
  }

  return (
    <form onSubmit={submit} aria-label="Add a ticket category" className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor={nameId} className="text-[15px] font-semibold text-ink">
          New category
        </label>
        <input id={nameId} className={FIELD} value={name} maxLength={NAME_MAX} onChange={(event) => setName(event.target.value)} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={teamSelectId} className="text-[15px] font-semibold text-ink">
          Team
        </label>
        <TeamSelect id={teamSelectId} teams={teams} value={teamId} onChange={setTeamId} />
      </div>
      <Button type="submit" size="touch" disabled={create.isPending || !validName(name)}>
        {create.isPending ? "Adding…" : "Add category"}
      </Button>
      {create.isError && (
        <p role="alert" className={`${ERROR} basis-full`}>
          Not added: {create.error.message}
        </p>
      )}
    </form>
  );
}
