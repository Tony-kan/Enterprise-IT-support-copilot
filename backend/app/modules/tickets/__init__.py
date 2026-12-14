"""Tickets and incidents (PROJECT_OVERVIEW.md §7.7).

Implemented (roadmap step 2): employees raise tickets and follow their own;
IT works a queue, triages (team, category, priority, affected service,
assignee), adds replies and internal notes, and resolves with a written
resolution. Every change is kept in the ticket's history. Visibility is
enforced in the service's queries: requesters see only their own tickets and
never IT's notes.

Planned: tickets created by the agent with a handover package (§7.8, step 8)
and links between related incidents.
"""
