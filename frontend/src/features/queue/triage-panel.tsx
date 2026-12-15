"use client";

import { type FormEvent, useState } from "react";

import { LoadError } from "@/components/common/query-state";
import { Button } from "@/components/ui/button";
import { PRIORITY_LABEL } from "@/features/tickets/ticket-text";
import { useEscalateTicket, useTicketOptions, useUpdateTicket } from "@/features/tickets/use-tickets";
import { useCurrentUser } from "@/features/identity/use-current-user";
import {
  ESCALATION_NOTE_MAX,
  ESCALATION_NOTE_MIN,
  PRIORITIES,
  type Priority,
  type TicketChanges,
  type TicketDetail,
} from "@/lib/api/tickets";

const FIELD = "min-h-11 w-full rounded-[10px] border border-line-input bg-surface px-3 text-base text-ink";
const LABEL = "text-[15px] font-semibold text-ink";

/**
 * IT's controls for one ticket: who has it, which team and category, how
 * urgent, what it affects, and moving it on. Only offered when the API says
 * the viewer may manage the ticket (`actions.manage`); the API checks again.
 *
 * The form starts from the ticket as loaded. Key it by `ticket.updatedAt` so
 * it starts again from the server's state after every change; otherwise a
 * stale field would be sent back as a change on the next save.
 */
export function TriagePanel({ ticket, onDone }: { ticket: TicketDetail; onDone: (message: string) => void }) {
  const options = useTicketOptions(ticket.actions.manage);
  const me = useCurrentUser();
  const update = useUpdateTicket(ticket.ref);
  const [assigneeId, setAssigneeId] = useState(ticket.assignee?.id ?? "");
  const [teamId, setTeamId] = useState(ticket.team?.id ?? "");
  const [categoryId, setCategoryId] = useState(ticket.category?.id ?? "");
  const [priority, setPriority] = useState<Priority>(ticket.priority);
  const [service, setService] = useState(ticket.affectedService ?? "");
  const [resolving, setResolving] = useState(false);
  const [resolution, setResolution] = useState("");
  const escalation = useEscalateTicket(ticket.ref);
  const [escalating, setEscalating] = useState(false);
  const [escalateTo, setEscalateTo] = useState("");
  const [note, setNote] = useState("");

  if (!ticket.actions.manage) return null;

  const changes: TicketChanges = {};
  if (assigneeId !== (ticket.assignee?.id ?? "")) changes.assigneeId = assigneeId || null;
  if (teamId !== (ticket.team?.id ?? "")) changes.teamId = teamId || null;
  if (categoryId !== (ticket.category?.id ?? "")) changes.categoryId = categoryId || null;
  if (priority !== ticket.priority) changes.priority = priority;
  if (service.trim() !== (ticket.affectedService ?? "")) changes.affectedService = service.trim() || null;
  const dirty = Object.keys(changes).length > 0;
  const myId = me.data?.id ?? null;
  const technicianIds = new Set(options.data?.technicians.map((technician) => technician.id));

  function apply(next: TicketChanges, message: string) {
    // mutateAsync, not mutate(…, { onSuccess }): a successful change refreshes
    // the ticket, which remounts this panel (see the key above), and TanStack
    // Query drops mutate() callbacks once their component unmounts. The parent
    // stays mounted, so it shows the message. A failure leaves the ticket as it
    // was, so this panel stays and shows `update.error`.
    update.mutateAsync(next).then(
      () => onDone(message),
      () => undefined,
    );
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (dirty) apply(changes, "Saved.");
  }

  function escalate(event: FormEvent) {
    event.preventDefault();
    const team = options.data?.teams.find((candidate) => candidate.id === escalateTo);
    if (!team || note.trim().length < ESCALATION_NOTE_MIN) return;
    // As in apply(): the parent shows the message, since success remounts this panel.
    escalation.mutateAsync({ teamId: team.id, note }).then(
      () => onDone(`Escalated to ${team.name}. It’s back in their queue, unassigned.`),
      () => undefined,
    );
  }

  function resolve(event: FormEvent) {
    event.preventDefault();
    if (!resolution.trim()) return;
    apply({ status: "resolved", resolution: resolution.trim() }, "Resolved. The requester can see how.");
  }

  return (
    <section aria-labelledby="triage-heading" className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="triage-heading" className="text-lg font-bold text-ink">
          Triage
        </h3>
        {/* Quick actions: take it, move it on. */}
        <div className="flex flex-wrap gap-2">
          {!ticket.assignee && myId && technicianIds.has(myId) && (
            <Button variant="secondaryOutline" size="touch" disabled={update.isPending} onClick={() => apply({ assigneeId: myId }, "It’s yours.")}>
              Take it
            </Button>
          )}
          {(ticket.status === "logged" || ticket.status === "assigned") && (
            <Button variant="secondaryOutline" size="touch" disabled={update.isPending} onClick={() => apply({ status: "in_progress" }, "Work started.")}>
              Start work
            </Button>
          )}
          {ticket.isOpen && !escalating && (
            <Button variant="secondaryOutline" size="touch" disabled={update.isPending} onClick={() => setEscalating(true)}>
              Escalate…
            </Button>
          )}
          {ticket.isOpen && !resolving && (
            <Button size="touch" disabled={update.isPending} onClick={() => setResolving(true)}>
              Resolve…
            </Button>
          )}
          {ticket.status === "resolved" && (
            <>
              <Button variant="secondaryOutline" size="touch" disabled={update.isPending} onClick={() => apply({ status: "in_progress" }, "Reopened.")}>
                Reopen
              </Button>
              <Button size="touch" disabled={update.isPending} onClick={() => apply({ status: "closed" }, "Closed.")}>
                Close
              </Button>
            </>
          )}
        </div>
      </div>

      {escalating && (
        <form onSubmit={escalate} aria-label="Escalate to another team" className="flex flex-col gap-2 rounded-lg bg-surface-2 p-3">
          <label htmlFor="escalate-team" className={LABEL}>
            Pass it to
          </label>
          <select
            id="escalate-team"
            className={FIELD}
            value={escalateTo}
            disabled={!options.data}
            onChange={(event) => setEscalateTo(event.target.value)}
          >
            <option value="">Choose a team</option>
            {options.data?.teams
              .filter((team) => team.id !== ticket.team?.id)
              .map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
          </select>
          <label htmlFor="escalate-note" className={LABEL}>
            Note for them
          </label>
          <textarea
            id="escalate-note"
            rows={3}
            maxLength={ESCALATION_NOTE_MAX}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            aria-describedby="escalate-hint"
            className="rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink"
          />
          <p id="escalate-hint" className="text-sm text-muted-foreground">
            What you checked, what you found and what is left. Only IT sees this note. The ticket goes back to their
            queue, unassigned.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Button
              type="submit"
              size="touch"
              disabled={escalation.isPending || !escalateTo || note.trim().length < ESCALATION_NOTE_MIN}
            >
              {escalation.isPending ? "Escalating…" : "Escalate"}
            </Button>
            <Button type="button" variant="ghostLink" className="text-base" onClick={() => setEscalating(false)}>
              Cancel
            </Button>
          </div>
          {escalation.isError && (
            <p role="alert" className="text-sm font-semibold text-danger-ink">
              Not escalated: {escalation.error.message}
            </p>
          )}
        </form>
      )}

      {resolving && (
        <form onSubmit={resolve} className="flex flex-col gap-2 rounded-lg bg-ok-soft/60 p-3">
          <label htmlFor="resolution" className={LABEL}>
            How was it resolved?
          </label>
          <textarea
            id="resolution"
            rows={3}
            maxLength={5000}
            value={resolution}
            onChange={(event) => setResolution(event.target.value)}
            aria-describedby="resolution-hint"
            className="rounded-[10px] border border-line-input bg-surface p-3 text-base text-ink"
          />
          <p id="resolution-hint" className="text-sm text-muted-foreground">
            The requester reads this, and it becomes the record of the fix.
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            <Button type="submit" size="touch" disabled={update.isPending || !resolution.trim()}>
              Resolve ticket
            </Button>
            <Button type="button" variant="ghostLink" className="text-base" onClick={() => setResolving(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {options.isError ? (
        <LoadError onRetry={() => void options.refetch()} retrying={options.isFetching}>
          Teams, categories and technicians could not be loaded, so triage is unavailable until they load.
        </LoadError>
      ) : (
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>With</span>
            <select className={FIELD} value={assigneeId} disabled={!options.data} onChange={(e) => setAssigneeId(e.target.value)}>
              <option value="">Nobody yet</option>
              {options.data?.technicians.map((technician) => (
                <option key={technician.id} value={technician.id}>
                  {technician.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Priority</span>
            <select className={FIELD} value={priority} onChange={(e) => setPriority(e.target.value as Priority)}>
              {PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_LABEL[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Category</span>
            <select className={FIELD} value={categoryId} disabled={!options.data} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">Not set</option>
              {options.data?.categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Team</span>
            <select className={FIELD} value={teamId} disabled={!options.data} onChange={(e) => setTeamId(e.target.value)}>
              <option value="">Not set</option>
              {options.data?.teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 sm:col-span-2">
            <span className={LABEL}>Affected service</span>
            <input
              className={FIELD}
              value={service}
              maxLength={200}
              placeholder="e.g. Card payments at Store 04"
              onChange={(e) => setService(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <Button type="submit" variant="secondaryOutline" size="touch" disabled={!dirty || update.isPending}>
              {update.isPending ? "Saving…" : "Save changes"}
            </Button>
            {categoryId && !teamId && !ticket.team && (
              <span className="text-sm text-muted-foreground">The category’s usual team is set when you save.</span>
            )}
          </div>
        </form>
      )}

      {update.isError && (
        <p role="alert" className="text-sm font-semibold text-danger-ink">
          Not saved: {update.error.message}
        </p>
      )}
    </section>
  );
}
