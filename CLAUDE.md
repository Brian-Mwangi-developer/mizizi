@AGENTS.md

> Domain brief for this repo. Read it before any work. Then read `docs/AGENT_GUIDE.md` (rules, code map, known gaps) and check changes against `docs/USER_FLOWS.md` (click-by-click expected behaviour). Design walkthrough: `docs/DESIGN.md`.

# CLAUDE.md — Farm-to-EU Coffee Traceability Platform

Read this file before doing any work in this repo. It explains the problem domain, the actors, the data that must be traced, and the principles every feature must respect. UI/design tasks will be given separately — this file is the domain source of truth.

---

## 1. What we are building (one paragraph)

A platform that lets Kenyan coffee cooperatives record what each farmer delivers, pay farmers transparently via M-Pesa, and — as a by-product of those records — prove **which farm plots every exported lot of coffee came from**. Exporters and EU importers use that lineage to meet the **EU Deforestation Regulation (EUDR)**. Farmers benefit through market access, faster and visible payments, a guaranteed share of traceability premiums, and a delivery history usable for credit.

**The core asset is lot-to-plot lineage**, not farm mapping and not SMS alerts. SMS notifications and payments are features; the traceability graph is the product.

**Platform: web only — no mobile, at any point.** This is a browser-based web app. There is no native mobile app, no mobile-first design, no React Native/Expo, and no USSD product, now or later. Design for desktop/laptop browsers first; layouts may be responsive, but do not propose or build mobile apps.

**Product name: Mizizi Trace** ("Mizizi" is Swahili for "roots": every lot traced back to its plots). Not "Zao Bora". The official app domain is `mizizitrace.co.ke`. The name lives in one constant (`src/lib/brand.ts`) so it can change.

**Brand colour: Juniper**, a teal-leaning deep green (`#1D4F4A`, deep `#0F2E2B`), chosen over the common forest/emerald greens. One accent only; status is shown with a glyph plus a word, never colour alone. No gradients.

**Stack:**
- **Next.js** for the web app. No separate backend server: data access is Next.js server actions and route handlers.
- **Drizzle ORM on PostgreSQL**, run locally in Docker (`web/docker-compose.yml`). `pnpm setup:local` generates env files, starts Postgres, pushes the schema and seeds sample data.
- **shadcn/ui** components (base-nova style, on Base UI), **sonner** toasts for feedback, **motion** on the landing page only.
- **Better Auth** for authentication (sign-in, sessions, organisation accounts and roles, SMS/phone verification, two-factor for payout approvers). Use Better Auth's built-in features and plugins rather than custom auth; check the current Better Auth docs for exact plugin names and APIs before writing auth code.

**Who uses it: cooperatives and licensed exporters.** The product is built for (1) cooperatives, who record deliveries, pool and track lots, and pay members, and (2) licensed exporters/dealers, who get the exact, direct evidence an EU operator needs for the EUDR Due Diligence Statement. **Farmers do not log in or use the app.** They are data subjects: the cooperative records their deliveries, plots and consent on their behalf, and farmers receive SMS receipts and printed or SMS statements from their cooperative. EU importers do not get accounts; they receive the exporter's evidence pack (GeoJSON + supplier list) as a download or share link.

---

## 2. Scope

- **Commodity: coffee is the main focus for now**, because we know its process end to end (cherry → parchment → outturn → sale → export, section 3). Every flow, screen, data model and piece of copy should be coffee-specific: use coffee terms (cherry, parchment, outturn, grades, NCE), not generic "produce" or "crop". Other commodities are not designed for until explicitly scoped.
- **Commodity (MVP): coffee only.** Coffee is in EUDR scope; avocado is not (avocado falls under EU food-safety / pesticide-residue / plant-health rules and Kenya's government-run National Horticulture Traceability System, NHTS). Do not mix the two models. Avocado is a possible later phase.
- **Geography:** Kenya → EU.
- **Out of scope:** issuing export licences, replacing government registries (county grower registers, NHTS), acting as a marketing agent or dealer, holding farmer money.

---

## 3. How Kenyan coffee actually moves (the real chain)

```
Farmer (plot)
  └─ delivers cherry daily ──► Cooperative factory (wet mill)  — weighs, records per member
        └─ pulps/ferments/dries ──► Parchment lot (pooled from many farmers)
              └─ sent for milling ──► Dry miller (SERVICE ONLY — does not own or sell)
                    └─ hulls/grades ──► Outturn: one parchment lot → several graded lots (AA, AB, PB, C, …)
                          └─ Marketing agent (appointed by the cooperative) catalogues lots
                                └─ Sold via: Nairobi Coffee Exchange (auction) | direct sale | international exchange
                                      └─ Licensed coffee dealer / exporter buys, ships
                                            └─ EU importer ("operator") files EUDR Due Diligence Statement
```

Key facts agents must not get wrong:
- **The cooperative owns the coffee** (on behalf of members) until it is sold. Title passes to the buyer at sale.
- **The miller is a service provider.** It issues *outturn statements* (grades, weights) to the grower/cooperative, the regulator and the marketing agent.
- **The marketing agent sells**, not the miller and usually not the cooperative directly. Kenyan law separates grower, miller, marketing agent and trader roles. Some cooperative unions hold several licences.
- **The Coffee Act, 2026** (in force 27 March 2026) is the governing law. It requires coffee businesses to run a traceability system; counties keep grower registers; sales channels are exchange auction, direct sale (benchmarked through an exchange), international exchanges, and others the Cabinet Secretary prescribes.
- **~80% of coffee is sold through the Nairobi Coffee Exchange (NCE)**; the rest by direct sale.
- **The EU takes ~55–60% of Kenya's coffee exports.**

## 4. Where lineage breaks (the problem we solve)

1. **Pooling at the factory** — hundreds of farmers' cherry becomes one parchment lot.
2. **Splitting at the dry mill** — one parchment lot becomes several graded lots; buyers may also buy only part of a graded lot.
3. **Records are fragmented across four parties** (cooperative, miller, marketing agent, dealer), mostly paper or Excel, with no shared IDs.

Our system must preserve the link **plot → farmer → delivery → parchment lot → graded lot → sale contract → shipment** across every pool and split.

---

## 5. EUDR — what the data must satisfy

- **Application dates:** 30 Dec 2026 for large/medium operators and traders; 30 Jun 2027 for micro/small enterprises. (Soluble coffee joins scope later.) Verify against official EU sources before relying on any date in code or copy.
- **Who carries the legal duty:** the EU operator who first places coffee on the EU market (usually the importer) files a Due Diligence Statement (DDS) in the EU's TRACES system.
- **What they need from us, per shipment/lot:**
  - Geolocation of **every** plot that contributed (WGS84). Plots ≤ 4 ha: a single point is enough; plots > 4 ha: a polygon.
  - Production date or time range.
  - Supplier details along the chain.
  - Evidence the land was not deforested after **31 Dec 2020**, and that production was legal under Kenyan law.
- **Kenya is classified low-risk**, so operators may use *simplified* due diligence — but they **must still collect geolocation and the rest of the information**. Low risk ≠ no data.
- **Output format:** export lot data as GeoJSON plus a supplier list that an importer can attach to a DDS.

---

## 6. Actors and what each needs

| Actor | Role | What they need from the platform |
|---|---|---|
| Farmer *(not an app user)* | Grows coffee, member of a cooperative | Recorded by the cooperative. Receives SMS delivery receipts and payout statements (kg → lot → sale price → deductions → payout). Consent for plot-data sharing is captured and stored by the cooperative |
| Cooperative (factory clerk, manager, committee) — **primary user** | Collects cherry, owns coffee until sale | Record deliveries per member, manage lots, run M-Pesa payouts, generate member statements |
| Dry miller *(not an app user in MVP)* | Service provider | Issues the outturn statement; the cooperative enters or uploads it to link graded lots to the parchment lot |
| Marketing agent | Sells on the cooperative's behalf | Lot catalogue linked to lineage |
| Licensed dealer / exporter — **primary user** | Buys and ships | Lineage + EUDR pack for each purchased lot or partial lot |
| EU importer *(no account)* | Files DDS | Receives the exporter's evidence pack: GeoJSON + supplier info per shipment |
| County / regulator | Grower registers, oversight | Read-only reporting; never replace their registry |

---

## 7. Core domain concepts (data model guidance)

Model these as first-class entities with stable IDs:

- **Farmer** — identity, cooperative membership number, phone (M-Pesa), consent records.
- **Plot** — belongs to a farmer; point or polygon (WGS84); area (ha); deforestation-check status and evidence; source of mapping.
- **Delivery** — farmer, plot(s), factory, date, cherry kg, clerk. This is the atomic traceability event and also the payment basis.
- **ParchmentLot** — created by pooling deliveries; holds a list of contributing deliveries with kg.
- **MillingOutturn** — transforms one ParchmentLot into many **GradedLot**s (grade, kg, miller, date).
- **GradedLot** — saleable unit; may be split further at sale.
- **Sale** — channel (NCE / direct / international exchange), buyer (dealer), price, kg, date, marketing agent.
- **Shipment** — exporter, destination, one or more GradedLot portions.
- **Payout** — farmer, amount, source sale(s), deductions, M-Pesa reference, status.
- **Premium** — extra value from traceable/direct sales and the rule for sharing it with farmers.

Lineage rules:
- Every split and pool is an **edge** with quantities. Lineage is a directed graph (DAG), not a single foreign key.
- Use **mass balance**: kg in must reconcile with kg out at every step, with explicit, recorded loss ratios (cherry → parchment → clean coffee). Flag anything that doesn't reconcile.
- **Never edit history in place.** Corrections are new events that reference the original (an audit trail).
- Any graded lot or shipment must be able to answer: *which plots, which farmers, what share by kg, when produced.*

---

## 8. Farmer-impact principles (non-negotiable)

Features must not shift cost or risk onto farmers.
1. **Farmers pay nothing.** Exporters and importers pay for compliance data; cooperatives pay for operations tools.
2. **Visible payments** — every farmer receives (by SMS or printed statement from the cooperative) delivered kg → lot → sale price → deductions → payout.
3. **Premium pass-through** — a configured, visible share of any traceability or direct-sale premium goes to farmers, pro-rata by delivered kg.
4. **Speed** — track and reduce the days from sale to M-Pesa payout.
5. **Consent and data ownership** — plot data is shared only with recorded consent (captured by the cooperative), and every access is logged so the cooperative can tell a farmer who accessed it.
6. **Inclusion** — farmers need no smartphone or account: SMS receipts and statements in Swahili and English; the cooperative web app works on slow connections and offline at the factory, syncing later.

Impact metrics the system should capture from day one:
- days from sale to payout
- share of the sale price that reaches the farmer
- % of members mapped and linked to lots
- premium per kg passed to farmers
- farmers who got advances or loans from their delivery history
- payment disputes

---

## 9. Integrations (expected)

- **M-Pesa (Safaricom Daraja)** — B2C payouts to farmers; possibly STK push for cooperative fees.
- **Africa's Talking** — SMS notifications (delivery receipts, payout alerts) that link to the web app. USSD is out of scope unless explicitly added.
- **EU TRACES** — we produce files for the importer to attach; we do not file the DDS on their behalf unless explicitly scoped.
- **Deforestation checks** — the EU Observatory maps or other satellite datasets as one input; store the evidence and its source.
- **Government systems** (county grower registers, AFA/Coffee Board) — integrate or reference; never compete with them.

---

## 10. Things that are NOT true (common wrong assumptions)

- "Cooperatives can't export because they lack traceability." False — export licensing depends on capital, volume, licence category and buyers. Traceability does not unlock a licence.
- "The miller sells the coffee." False — the marketing agent sells; the miller provides a service.
- "Avocado is in EUDR." False.
- "Kenya is low-risk, so no geolocation is needed." False.
- "A GPS point at the farmer's homestead or the collection centre is enough." False — it must be the coffee plot.

## 11. Open questions (do not hard-code answers)

- Exact traceability-system requirements under the Coffee Act, 2026 regulations.
- Whether AFA, the Coffee Board or counties will mandate a specific system or data schema.
- How partial-lot purchases are recorded at NCE and in direct sales.
- Typical cherry → parchment → clean coffee conversion ratios per factory (make them configurable).
- How existing players (e.g. KAHAWA+ by NACCU and Dimitra) share or expose data.

When unsure about a regulatory fact, say so and flag it for verification; do not invent rules.

---

## 12. Glossary

- **Cherry** — the harvested coffee fruit.
- **Parchment** — the bean after pulping and drying, still in its husk.
- **Clean coffee / green coffee** — the bean after hulling at the dry mill.
- **Outturn** — the miller's statement of grades and weights from a parchment lot.
- **Grades** — AA, AB, PB, C, E, TT, T, etc.
- **NCE** — Nairobi Coffee Exchange (weekly auction).
- **Marketing agent** — licensed party selling coffee on behalf of a cooperative.
- **Dealer** — licensed buyer and exporter.
- **DDS** — EUDR Due Diligence Statement.
- **TRACES** — the EU system where DDS are filed.
- **Plot** — a land parcel where coffee is grown.
- **Mass balance** — reconciling quantities in and out at each step.