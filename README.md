# Mizizi Trace

Coffee traceability for Kenyan cooperatives and licensed exporters. Official app: https://mizizitrace.co.ke.

**Cooperatives** record every delivery against the plot it came from. They pool deliveries into parchment lots, enter the miller's outturn, record sales and pay members.

**Licensed exporters** trace each lot they buy back to its plots. They send EU importers the exact evidence the EU Deforestation Regulation (EUDR) requires: plot GeoJSON, the supplier chain, mass balance, deforestation and legality evidence, and a signed report and certificate that anyone can verify by QR code.

*Mizizi* is Swahili for "roots"; the product is called **Mizizi Trace**.

- **Domain brief (read before changing anything):** [`CLAUDE.md`](CLAUDE.md)
- **Design walkthrough with every screen:** [`docs/DESIGN.md`](docs/DESIGN.md)
- **Working with an AI agent? Start here:** [`docs/AGENT_GUIDE.md`](docs/AGENT_GUIDE.md) (rules, code map, known gaps)
- **Click-by-click user flows (the expected behaviour):** [`docs/USER_FLOWS.md`](docs/USER_FLOWS.md)
- **SMS server (Africa's Talking), a separate service in `src/server`:** [`src/server/README.md`](src/server/README.md)

## Run it locally

You need Node 22+, pnpm 11 and Docker running.

```bash
pnpm install
pnpm setup:local   # generates .env.local, starts Postgres in Docker, migrates, seeds a full 2026 season
pnpm dev           # http://localhost:3000
```

`pnpm setup:local` runs these steps:
1. **Env file.** `scripts/setup-env.mjs` writes `.env.local` with a fresh `BETTER_AUTH_SECRET` and Postgres password. It only fills in missing values, so it's safe to re-run. `.env.local` is git-ignored; never commit it.
2. **Database.** `docker compose` starts **Postgres 17** as the container `mizizi-db`, on host port **5442**.
3. **Schema.** Drizzle applies the migrations in `drizzle/`.
4. **Sample data.** `scripts/seed.ts` loads a realistic season:
   - 2 cooperatives (1 with three factories), 1 licensed exporter and 1 organisation still pending review;
   - about 200 farmers with plots in Nyeri;
   - about 3,700 deliveries;
   - lots at every stage, including one mass balance gap and unmapped plots;
   - part-lot sales and two payout runs;
   - evidence packs with real generated files.

### Sample accounts

The password for all of them is the `SEED_PASSWORD` in `.env.local` (default `Mizizi.Demo.2026`).

| Email | What you'll see |
|---|---|
| `jane@gikanda.example` | Cooperative admin: everything on the co-op side |
| `mary@gikanda.example` | Factory clerk: records deliveries only |
| `samuel@gikanda.example`, `esther@gikanda.example` | Committee members: approve payout runs |
| `wambui@othaya.example` | Admin of a second cooperative |
| `daniel@kahawa-export.example` | Licensed exporter: trace lots, build and sign EUDR packs |
| `peter@mugaga.example` | An organisation still waiting for licence review |

### Useful scripts

| Script | What it does |
|---|---|
| `pnpm db:reset` | Drop everything, migrate and reseed |
| `pnpm db:seed` | Reseed sample data (wipes existing sample data) |
| `pnpm db:generate` | Create a migration after changing `src/db/schema` |
| `pnpm db:down` | Stop the Postgres container |
| `pnpm test` | Unit tests for the lineage engine (attribution, mass balance, readiness, payouts) |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | Checks |

## What works

### Cooperative

- **Record delivery.**
  - Search by member number or name, then pick the plot, quality and weight.
  - Saving writes an SMS receipt in Kiswahili.
  - With no connection, deliveries queue in the browser and sync when it returns.
- **Corrections** never edit history: they add a linked entry and appear in the audit trail.
- **Lots.**
  - Pool unpooled deliveries into a parchment lot.
  - Weigh the parchment and send it to the mill.
  - Enter the outturn statement by grade.
  - Mass balance is checked against each factory's configurable ratio and tolerance.
- **Sales.** Each sale is linked to a graded lot or part of one; overselling is blocked. The buyer is an exporter on Mizizi Trace or a named outside buyer.
- **Payouts.**
  - Pro-rata by delivered cherry, showing every deduction and the farmers' premium share.
  - Needs 3 committee approvals, then sends with an SMS statement per member.
  - Lines whose M-Pesa number needs checking are held back.
- **Plots and consent.**
  - Map of every plot; record coordinates and the deforestation check.
  - Consent per farmer, and an access log of every time a buyer opened their plot data.

### Exporter

- **EUDR readiness** for every purchased lot.
- **Trace** by graded lot, sale, parchment lot, shipment, container or pack. It shows the chain of custody, map, contributing plots, pro-rata kg and mass balance. Each trace is logged to the cooperative's access log.
- **Evidence pack builder.** Pick whole or part lots for a shipment.
- **Signing.**
  - A pack won't sign while any plot lacks a location, a polygon (over 4 ha), a clear check or consent, or while mass balance doesn't reconcile.
  - Signing needs the declaration and a one-time code.
- **Generated files** (stored byte for byte with SHA-256):

  | File | Contents |
  |---|---|
  | `evidence_summary.pdf` | 5 pages, with a QR code on every page |
  | `certificate.pdf` | 1 page, with QR code, serial and micro-text |
  | `plots.geojson` | Plot geometry for TRACES |
  | `suppliers.csv` | The supply chain, with licences |
  | `mass_balance.csv` | Every pool and split |
  | `manifest.json` | Hashes and signature |

- **Versions.** A correction creates a new version; old versions stay verifiable and show as superseded.

### Public (no account)

- **`/verify/<code>`** (what the QR opens) shows one of:
  - **authentic and current**;
  - **superseded**;
  - **not verified**.

  Drop a file to check its SHA-256 in the browser; the file isn't uploaded.
- **`/p/<token>`** is the EU importer's share page. Downloads are logged, and the importer can report the DDS reference back.

## Not connected yet

These parts are honest stand-ins, and each one says so in the UI.

| Integration | Today |
|---|---|
| **SMS** (Africa's Talking) | **Connected** through `src/server` (`pnpm server:dev`). In `SMS_MODE=demo`, only allowlisted numbers are texted and the rest are marked skipped on the **SMS outbox** page. Signing codes are shown in a toast in local builds |
| **M-Pesa** (Daraja B2C) | Payout runs use **sandbox** references |
| **Maps API** | `PlotMap` draws real coordinates as SVG; swap it for a map component with the same props |
| **Licence review** | Done in the existing admin's review queue. Locally, the pending page has a clearly labelled "approve as reviewer" button that's disabled in production |
| **Email verification** | Off locally (no email provider) |

Regulatory details (EUDR dates, Kenya's risk rating, TRACES field names) are marked "verify" wherever they appear.

## Stack and layout

- **Next.js 16** (App Router, Cache Components, `proxy.ts`), React 19, TypeScript
- **Better Auth** (email and password, organisation plugin with custom roles) on **Drizzle ORM** and **PostgreSQL 17**
- **shadcn/ui** (base-nova on Base UI), Tailwind CSS 4, sonner toasts, motion (landing page only)
- **@react-pdf/renderer** for PDFs, `qrcode`, `jszip`

```
src/
  app/(auth)/        sign in, apply
  app/(app)/coop/    cooperative workspace
  app/(app)/exporter exporter workspace
  app/verify, app/p  public verification and importer share pages
  app/api/           Better Auth, file and zip downloads
  db/schema/         Better Auth tables (generated) and the coffee domain
  lib/lineage.ts     attribution, mass balance, readiness, payout maths (unit tested)
  lib/packs/         GeoJSON, CSV, PDF and certificate generation
  lib/actions/       server actions
scripts/             env generation, seed, reset
```

Photos on the landing page are from Pexels; see `public/images/landing/CREDITS.md`.
