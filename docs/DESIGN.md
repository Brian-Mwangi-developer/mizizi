# Mizizi Trace design

The UI design for Mizizi Trace: who uses it, how they move through it, and what each screen does. Images in `docs/design/` are exports from the Figma source file.

> **Naming and colour.** The Figma boards were drawn under the working name *Zao Bora* in a forest green. The product is now **Mizizi Trace** with a **Juniper** green (`#1D4F4A`). Layout, flows and content are unchanged; the app in this repo uses the new name and colour.

**Figma source:** [Zao Bora: Coffee Traceability, User Journeys & UI](https://www.figma.com/design/3IHavxQlCgidEpx94aqo1w). Ask Brian for access; it lives in his Drafts.

| Figma page | What's on it |
|---|---|
| 00 Cover | Title and scope |
| 01 Research & theme | Reference designs from Figma Community and Dribbble, and the "Highland Ledger" theme |
| 02 User journeys | Personas, journey maps, lot-to-plot lineage flow |
| 03 Sign in & onboarding | Sign in; organisation application with licence check |
| 04 Cooperative workspace | Eight screens for the cooperative |
| 05 Exporter workspace & evidence pack | Exporter screens, reports, generate and sign |
| 06 DDS export: the actual reports | The PDF report, data files, certificate and QR verification |

---

## 1. Who it is for

Two customers use the app. Farmers, millers and EU importers are served by it but never sign in.

| User | Role | Main job |
|---|---|---|
| **Cooperative** (factory clerk, manager, committee) | Owns members' coffee until it's sold | Record every delivery against the plot it came from; pool, mill and sell lots; pay members by M-Pesa |
| **Licensed exporter** (compliance lead) | Buys at the Nairobi Coffee Exchange (NCE) or directly; ships to the EU | Trace each purchased lot to its plots; give the EU importer exactly the evidence its Due Diligence Statement (DDS) needs |
| Farmers *(no account)* | Grow the coffee | Get SMS receipts and statements; the co-op holds their consent |
| EU importer *(no account)* | Files the DDS in TRACES | Opens the exporter's evidence pack from a secure link |

![Personas](design/02-personas.png)

## 2. The product is the lineage graph

Every pool (many deliveries into one parchment lot) and split (one parchment lot into graded lots, one graded lot across several buyers) is a recorded edge with kilograms. Mass balance is checked at every step, and corrections are new events that never overwrite old ones.

![Lineage flow](design/02-lineage-flow.png)

![Journey maps](design/02-journey-maps.png)

## 3. Research and theme

There are few agritech designs in Figma Community, so the patterns were borrowed from heavily used kits and adapted:

| Pattern | Source | Used for |
|---|---|---|
| Search by ID, then map and timeline | Logistics "Tracking App" kit | Trace a lot |
| One big total, then the breakdown | Fintech "Financy" kit | Payout run |
| Status tiles over a table | Agri SaaS dashboards on Dribbble | Both workspaces |

Theme rules:
- One accent colour.
- A status is a glyph plus a word, never colour alone.
- Borders, not shadows. No gradients.
- IDs in a monospace font.

![Research](design/01-research.png)
![Theme](design/01-theme.png)

## 4. Sign in and onboarding

- One sign in for both customer types.
- Organisations apply with their Coffee Act licence and stay **pending** until approved; nothing about farmers is visible before then.
- Authentication is Better Auth: email and password, organisations with roles, and a 2-step code for payout approvers and pack signers.

![Sign in](design/03-sign-in.png)
![Apply](design/03-apply-org-type.png)

## 5. Cooperative workspace

| Screen | Purpose |
|---|---|
| Overview | Intake, lots, what needs action |
| Record delivery | Member, then plot, then quality, then weight. Works offline and sends an SMS receipt |
| Members | Register import; mapping and consent status |
| Lot detail | Lineage, outturn entry from the miller's statement, mass balance |
| Sales | Links each sale to a graded lot, including part lots |
| Payout run | Pro-rata by kg; deductions and premium visible; committee approvals; M-Pesa |
| Plots & mapping | Plot geometry and deforestation status (a Maps API goes here later) |
| Evidence & consent | Who opened which farmers' plot data |

![Overview](design/04-coop-overview.png)
![Record delivery](design/04-record-delivery.png)
![Lot detail](design/04-lot-detail.png)
![Payout run](design/04-payout-run.png)
![Plots](design/04-plots-mapping.png)

## 6. Exporter workspace

| Screen | Purpose |
|---|---|
| Overview | EUDR readiness of every lot bought |
| Trace a lot | Search an ID to see the chain of custody, map, contributing plots and mass balance |
| Evidence pack | Checklist of what the EUDR requires; it won't generate while anything is missing |
| Reports | Every pack, its versions, downloads and the DDS reference once filed |
| Generate & sign | Final checks, the exporter's declaration, and a 2-step code |

![Exporter overview](design/05-exporter-overview.png)
![Trace a lot](design/05-trace-lot.png)
![Evidence pack](design/05-evidence-pack.png)
![Reports](design/05-reports.png)
![Generate and sign](design/05-generate-sign.png)

## 7. The due diligence export

The system produces the evidence; the EU operator files the DDS in TRACES. Mizizi Trace never files on anyone's behalf.

![Export flow](design/06-export-flow.png)

**What's in a pack:**

| File | Contents |
|---|---|
| `evidence_summary.pdf` | Summary, lineage and mass balance, geolocation, legality, consent, which value goes in which DDS field, and the declaration |
| `plots.geojson` | Every contributing plot in WGS84: points for plots up to 4 ha, polygons above. Uploaded to TRACES |
| `suppliers.csv` | Every actor in the supply chain, with licences |
| `mass_balance.csv` | Every pool and split, in kg |
| `manifest.json` | SHA-256 of each file, plus the signature |

![PDF summary](design/06-pdf-summary.png)
![PDF lineage](design/06-pdf-lineage.png)
![PDF geolocation](design/06-pdf-geolocation.png)

### Trust: certificate and QR verification

The exporter attaches a one-page certificate to its shipping documents and prints 40 × 50 mm stickers for the coffee batches, either from the **Print 40×50 labels** button on a signed pack or from `batch_labels.pdf`. Each label carries one graded lot code and the same QR as the certificate. Anyone can scan that sticker, the certificate, or any page of the report to open the live record. They'll see one of three results:

| Result | Meaning |
|---|---|
| **Authentic and current** | Issued through Mizizi Trace, unchanged, and the latest version |
| **Superseded** | An older version; ask the exporter for the current one |
| **Not verified** | The file's fingerprint or contents don't match what was issued |

![Certificate](design/06-certificate.png)
![Verified](design/06-verify-authentic.png)
![Superseded](design/06-verify-superseded.png)
![Altered](design/06-verify-altered.png)

## 8. Landing page

The landing page sells to both customers. It follows the habits of premium product sites (Stripe, Linear, Mercury, Aesop): one clear promise, proof in plain facts, real photography and motion only to reveal content. Brief rules: **no badges, no hyphens in the copy, no gradients**. Photos are from Pexels (`public/images/landing/CREDITS.md`). Figma page: *07 · Landing page (proposal)*.

![Research](design/07-landing-research.png)

| Desktop | Phone |
|---|---|
| ![Desktop](design/07-landing-desktop.jpg) | ![Phone](design/07-landing-phone.jpg) |

## Open items

- **TRACES formats:** GeoJSON property names and the DDS field mapping must be checked against the current TRACES specification.
- **Licence numbers and dates:** in the designs they're placeholders.
- **EUDR dates and Kenya's risk rating:** check against official EU sources before relying on them.
