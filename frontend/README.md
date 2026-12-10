# Frontend

Next.js (App Router) application for the Enterprise IT Support Copilot. See the
[root README](../README.md) and [PROJECT_OVERVIEW.md](../PROJECT_OVERVIEW.md)
for what the product does.

**Status:** initialised only. No product features are implemented.

## Stack

Next.js 16, React 19, strict TypeScript, Tailwind CSS 4, shadcn/ui, TanStack
Query, Zod, Vitest with Testing Library.

## Requirements

- Node.js 22.12 or later
- pnpm, pinned through the `packageManager` field in `package.json`. Run
  `corepack enable` once, or prefix commands with `corepack`
  (for example `corepack pnpm install`).

## Setup

```bash
cp .env.example .env.local
pnpm install
```

`NEXT_PUBLIC_API_BASE_URL` points at the FastAPI backend. Anything prefixed
`NEXT_PUBLIC_` is shipped to the browser, so secrets never go in this file.

## Commands

| Command          | What it does                        |
|------------------|-------------------------------------|
| `pnpm dev`       | Start the dev server on port 3000   |
| `pnpm build`     | Production build                    |
| `pnpm start`     | Serve the production build          |
| `pnpm lint`      | ESLint                              |
| `pnpm typecheck` | TypeScript, no emit                 |
| `pnpm test`      | Vitest, single run                  |
