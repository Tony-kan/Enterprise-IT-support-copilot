# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-10

## Context

The project is starting from an empty repository, with a product specification
that leaves several technical choices open. Without a record, the reasons
behind early choices are lost and later contributors either repeat the debate
or undo a decision without knowing why it was made.

## Decision

Record significant architecture decisions as numbered Markdown files in
`docs/adr/`, using [template.md](template.md).

## Consequences

- A decision is reviewable alongside the code that implements it.
- Reversing a decision means writing a superseding ADR, which forces the
  reason to be stated.
