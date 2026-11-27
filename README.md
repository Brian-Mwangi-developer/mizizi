# Mizizi

Coffee traceability for Kenyan cooperatives and licensed exporters. Cooperatives record every delivery against the plot it came from, pool and sell lots, and pay members. Licensed exporters trace each lot they buy back to its plots and send EU importers the exact evidence the EU Deforestation Regulation (EUDR) requires.

*Mizizi* is Swahili for "roots".

- **Domain brief (read first):** [`CLAUDE.md`](CLAUDE.md)
- **Design walkthrough with screens:** [`docs/DESIGN.md`](docs/DESIGN.md)

> **Status:** in active development. This README is updated as features land.

## Stack

- **App:** Next.js 16 (App Router, Cache Components), React 19, TypeScript
- **UI:** shadcn/ui (base-nova), Tailwind CSS 4, sonner toasts, motion on the landing page
- **Auth:** Better Auth (email and password, organisations and roles)
- **Data:** Drizzle ORM on PostgreSQL 17, running locally in Docker
- **No separate backend:** server actions and route handlers do the work

## Run it locally

You need Node 22+, pnpm 11 and Docker running.

```bash
pnpm install
pnpm setup:local   # writes .env.local with fresh secrets, starts Postgres in Docker, migrates, seeds sample data
pnpm dev     # http://localhost:3000
```

`.env.local` is generated for you and is git-ignored. Never commit it.
