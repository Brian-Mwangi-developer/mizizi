# User flows: where to click and what should happen

This is the reference walkthrough of Mizizi Trace, written for teammates and their AI agents. If a screen does something different from what's written here, treat it as a bug. Don't treat it as a new way the product works. If you change a flow on purpose, update this file in the same PR.

It was last walked end to end in a real browser on **28 Nov 2026** against a freshly seeded database.

## Before you start

```bash
pnpm db:reset   # clean seeded 2026 season
pnpm dev        # http://localhost:3000
```

Follow these conventions while you walk the flows:

- **Accounts.** All seeded accounts use the password `Mizizi.Demo.2026`, unless `.env.local` sets a different `SEED_PASSWORD`. The account list is in [`AGENT_GUIDE.md` §5](AGENT_GUIDE.md#5-run-reset-and-check).
- **Switching users.** Use the avatar menu at the bottom of the sidebar, then **Sign out**. Separate browser profiles or incognito windows work too.
- **Signing codes.** SMS isn't connected locally, so a **toast shows the signing code**.
- **Flow order.** Run the flows in the order given. Flows 3 to 9 continue the same story: one lot, from delivery through to the EU importer.
- **Changing values.** Numbers below come from the seed. IDs such as receipt numbers, sale codes and verify codes are generated, so yours will differ. Wherever you see `<…>`, use the value your screen shows.

```
Flow 1  Apply & approval ─────────────── new organisation
Flow 1b Set up a new cooperative ─────── factory, members, plots
Flow 2  Sign in & routing
Flow 3  Clerk records a delivery ─┐
Flow 4  Correct a delivery        │ cooperative side
Flow 5  Pool → weigh → outturn    │
Flow 6  Record a sale             │
Flow 7  Payout: prepare, approve, send
                                  │
Flow 8  Plots & consent ──────────┘
Flow 9  Exporter: trace → pack → sign ─── exporter side
Flow 10 Public verify (QR) ─────────────── anyone
Flow 11 EU importer share page ─────────── no account
Flow 12 New version / superseded
Flow 13 Blocked pack (readiness gate)
Flow 14 Live SMS with one phone ───────── SMS server
```

---

## Flow 1: Apply for an account and get approved

**Who:** someone new from a cooperative or an exporter.

1. On `/`, click **Apply for access** (or go to `/apply`).
2. **Step 1:** pick **Cooperative or society** or **Licensed exporter**, then click **Continue**.
3. **Step 2:** fill **Registered name**, **Registration no.** and **County**, then the **Coffee Act licence** type and **Licence number**. Click **Continue**.
   - Continue must not submit the form. It only moves to the next step.
4. **Step 3:** fill **Full name**, **Work email** and **Password** (at least 10 characters), then click **Submit application**.
5. ✓ A toast says **"Application received"** and you land on `/pending`, which says the application is being reviewed.
6. Click **Check again**. Nothing changes, because the application is still pending.
7. Dev only: click **Approve as reviewer**. ✓ A toast says **"Approved for local testing"** and you're redirected to `/coop` or `/exporter`.

**Must not happen:** a pending organisation reaching any `/coop` or `/exporter` page. `requireOrg` should redirect it to `/pending`.

---

## Flow 1b: Set up a new cooperative

**Who:** the admin of a cooperative approved in Flow 1. It has no factories, members or deliveries yet.

1. Open `/coop`.
   - ✓ The subtitle reads "Finish setting up `<org>`: 0 of 3 steps done".
   - ✓ The **Set up your cooperative** checklist shows three steps:
     - Add the factory your members deliver to;
     - Register members and their coffee plots;
     - Record the first delivery.
   - ✓ Steps that depend on an earlier one say "After step 1" or "After step 2".
   - ✓ The page must not claim that everything is reconciled.
2. Click **Open** on step 1. This goes to `/coop/members`.
   - ✓ **Add member** is disabled until a factory exists.
3. Click **Add factory** and fill:
   - **Factory name:** `Kiamariga Factory`
   - **Receipt code:** `km` (it's saved as `KM`)
   - **Cherry to parchment:** `5.4`
   - **Tolerance (%):** `1`

   Click **Add factory**. ✓ A toast says **"Kiamariga Factory added"**.
   - A code already used in the same cooperative is refused.
4. Click **Add member**. The dialog is titled **Register a member**.
   - ✓ **Member number** is pre-filled with the next number in the series. A new cooperative starts at its initials plus `-00001`, for example `KF-00001`.
   - Fill:
     - **Full name:** `Njeri Wambugu`
     - **M-Pesa number:** `0722 418 903` (it's stored as `+254722418903`)
     - **Plot name:** `Shamba ya juu`
     - **Area (ha):** `1.2`
     - **Latitude / Longitude:** `-0.38214` / `36.95102`
   - Tick the **consent** box, then click **Register member**.
   - ✓ A toast says **"Njeri Wambugu registered"** and has an **Open member** action.
   - ✓ The table shows the member with plot `KF-00001-A` as **not checked**. The plot can't go into an EU pack until its deforestation check is recorded (Flow 8).
5. Open the member and click **Add plot** on the Plots panel. Leave the coordinates empty.
   - ✓ A toast says **"Plot KF-00001-B added"** and "Map it and record the deforestation check next."
   - ✓ The plot shows **Not mapped**, with a **Map** button.
6. Record a delivery for `KF-00001` (Flow 3). ✓ The receipt reads **`KM-26-000001`**.
7. Back on `/coop`. ✓ The checklist is gone, and "Needs action" lists "1 plot needs mapping".

**Must not happen:**
- a duplicate member number;
- a phone number that isn't a Safaricom number;
- only one of latitude and longitude being saved;
- a clerk seeing **Add factory** or **Add member**.

---

## Flow 2: Sign in and routing

1. Go to `/sign-in`, enter `jane@gikanda.example` and the password, then click **Sign in**.
2. ✓ A toast says **"Signed in"**. Cooperative users land on `/coop`, and exporters on `/exporter`.
3. While signed in as Jane, open `/exporter`. ✓ You're redirected to `/coop`, because the wrong kind of organisation can't open the other workspace.
4. Sign in as `peter@mugaga.example`. ✓ You go to `/pending`, because that organisation is still under review.
5. Sign out, then open `/coop`. ✓ You're sent to `/sign-in`.

---

## Flow 3: The factory clerk records a delivery

**Who:** `mary@gikanda.example` (clerk).

1. Sign in. ✓ The sidebar shows the cooperative workspace. A clerk only gets delivery actions.
2. Click **Record delivery** (sidebar, or the button on Deliveries). This opens `/coop/deliveries/new`.
3. In **Search member**, type `GK-04127` and pick **Wanjiku Kamau**.
   - ✓ The card shows the member number, factory, phone and **✓ Consent on file**.
4. Pick plot **GK-04127-A** and quality **Ripe red**.
5. On the keypad, enter `38.5`.
6. Click **Save and send SMS receipt**.
7. ✓ You see a success toast with the receipt number, in the form **`KG-26-NNNNNN`** (factory code, year, sequence). Seeded Kagumoini receipts use the same series. A preview of the SMS appears in **Kiswahili**, with kg, receipt and date.
8. ✓ The form resets for the next member.
9. Go to `/coop/deliveries`. ✓ The new row is at the top.

**Offline check:** in DevTools, go to Network and choose **Offline**, then save a delivery. ✓ It queues in the browser and shows as queued. Switch back to online, and ✓ it syncs and the queue empties.

**Role check:** as Mary, open `/coop`.
- ✓ "Needs action" shows nothing she can't act on: no payout approvals, outturns or mapping tasks.
- ✓ The subtitle reads "Nothing is waiting on you right now."
- As Samuel (committee), ✓ it lists payout run PR-0112 waiting for approval.

**Must not happen:** a clerk seeing **Pool into a parchment lot**, outturn forms or sale buttons.

---

## Flow 4: Correct a delivery (append-only)

**Who:** `jane@gikanda.example` (owner) or a manager.

1. On `/coop/deliveries`, click **Correct** on any row.
2. The dialog is titled **Correct `<receipt>`** and shows the recorded weight. Fill in:
   - **Change in kg:** `-0.5`
   - **What was wrong:** `Scale tare not zeroed`
3. Submit.
4. ✓ A toast says **"Correction recorded"** and "Linked to `<receipt>`. The original stays in the audit trail."
5. ✓ The original row is unchanged, and a linked correction entry appears.

**Must not happen:** the original delivery's kg changing in place.

---

## Flow 5: Pool, weigh, then enter the outturn

**Who:** Jane (owner or manager).

### 5a. Pool deliveries into a parchment lot

1. On `/coop/deliveries`, the **unpooled deliveries** panel lists a group per factory.
2. Click **Pool into a parchment lot** on a factory.
3. ✓ A toast says **"Pooled N deliveries into P-26-…"** and has an **Open lot** action. Click it.
4. ✓ The lot page shows the stage stepper (Deliveries, Pooled, At dry mill, Outturn entered, Sold, Paid) and the lineage panel **"Plot to delivery to parchment to graded lots"**.

### 5b. Weigh the dry parchment

1. On a lot in the drying stage (seeded: **P-26-123**), go to the panel **Weigh the dry parchment**.
2. Enter **Dry parchment (kg)**, choose a **Dry mill**, then click **Record and send to mill**.
3. ✓ A toast says **"Parchment weighed and sent to the mill"**, and the stage moves to **At dry mill**.
4. ✓ Until the outturn is entered, **Parchment to clean** shows "–" and never "0.0%".
5. ✓ Under mass balance, **Cherry to parchment** shows a ratio checked against the factory's configured ratio and tolerance. If it's outside the tolerance, it shows **⚠**.

### 5c. Enter the outturn statement

1. Open **P-26-121** from `/coop/lots`. It's seeded **At dry mill**.
2. In **Enter the outturn statement**, fill:
   - **Mill:** `Central Dry Mill`
   - **Statement no.:** `OT-2026-5650`
   - **Milled on:** today
   - Grades:

     | Grade | kg |
     |---|---|
     | AA | 1577 |
     | AB | 1208 |
     | PB | 302 |
     | C | 268 |

3. ✓ The live total reads **3,355 kg** at about **80.5% yield**.
4. Click **Save outturn**.
5. ✓ A toast says **"Outturn entered"**. The **Graded lots** panel lists **AA-26-121, AB-26-121, PB-26-121 and C-26-121**.
6. ✓ **Parchment to clean** now shows a ✓ ratio.

---

## Flow 6: Record a sale (whole lot or part of one)

**Who:** Jane.

1. On lot **P-26-121**, go to **Sales** and click **Record sale**. The dialog is titled **Record a sale**.
2. Fill:
   - **Graded lot:** `AA-26-121`
   - **Channel:** `NCE auction`
   - **Buyer (licensed dealer):** `Kahawa Export Ltd · on Mizizi Trace`
   - **Kg:** `1000`. This is a part of the lot.
   - **USD per kg:** `6.20`
   - **Date:** today
3. Click **Record sale**.
4. ✓ A toast says **"Sale S-26-… recorded"** and "The buyer can now trace this lot to its plots." The dialog closes.
5. ✓ **Graded lot sales** shows the kg sold and the kg remaining.
6. **Oversell check:** record another sale on AA-26-121 for more than the remaining kg. ✓ An error toast appears and nothing is saved.

---

## Flow 7: Prepare, approve and send a payout

### 7a. Prepare a payout run (manager or admin)

A run can only be prepared once **every grade of the lot is sold**, so members are paid once for the whole lot.

1. As Jane, open lot **P-26-119**. Only its AA grade is sold in the seed.
2. ✓ The Sales panel footer reads "Payout run: sell every grade first … `<n>` kg still unsold."
3. Use **Record sale** to sell the remaining kg of AB-26-119, PB-26-119 and C-26-119. The buyer can be "Another buyer".
4. ✓ The footer changes to "Every grade is sold" and shows **Prepare payout run**.
5. Click **Prepare payout run**. The dialog is titled **Prepare the payout for P-26-119** and shows the sale value and member count. Check the defaults:

   | Field | Default |
   |---|---|
   | KES per USD | 129.2 |
   | Milling & marketing % | 8 |
   | Levy % | 4 |
   | Traceability premium (USD/kg) | 0.25 |
   | Farmers' share of premium % | 60 |

6. Click **Prepare run**.
7. ✓ A toast says **"Payout run PR-0113 prepared"** and "`<n>` members. It needs 3 committee approvals before anything is sent." The dialog closes, and the lot links to the run with the status "waiting for approval".
8. ✓ Members whose phone number isn't a valid `+2547…` or `+2541…` number are marked held.

### 7b. Approve and send

The seeded run **PR-0112** (lot P-26-117) already has 2 of 3 approvals.

1. Sign in as `esther@gikanda.example` (committee), then open `/coop/payouts` and **PR-0112**.
2. ✓ The page lists **Members in this run**, with kg, gross, deductions, premium share and net for each member. Lines with an M-Pesa number that needs checking are marked as held.
3. Click **Approve (2 of 3)**.
4. ✓ A toast says **"Approved. The run is ready to send."** The status changes to **Approved, ready to send**.
5. Sign in as Jane, then open PR-0112 and click **Send by M-Pesa**. A confirm dialog opens, titled **Send this payout?** Click **Send payout**.
6. ✓ A toast says **"Paid N members (sandbox)"**, with the number held. The dialog closes, and the status changes to **Paid**.
7. Open `/coop/sms`. ✓ It has one **Kiswahili** payout statement per paid member: amount, M-Pesa reference, lot, kg (at most 1 decimal place), deductions, bonus, and days since the sale.

**Must not happen:**
- preparing a run while any grade is unsold, or preparing a second run for the same lot;
- sending before 3 approvals;
- the same person approving twice;
- a held line being paid.

---

## Flow 8: Plots and consent

**Who:** Jane.

1. Open `/coop/plots`. ✓ You see the plot map ("Maps API slot") and a table of plots.
2. On a plot with no geometry, click **Map**. On any other plot, click **Edit**.
3. Fill:
   - **Latitude:** `-0.42110`
   - **Longitude:** `36.98740`
   - **Deforestation check:** Clear
   - **Source:** e.g. `EU Observatory 2020 map`
4. Click **Save plot**. ✓ A success toast appears and the plot shows as geolocated and clear.
5. Open a member at `/coop/members/<id>`. Under **Plot data sharing**, toggle the switch.
   - ✓ Turning it on gives the toast **"Consent recorded"**.
   - ✓ Turning it off gives **"Consent withdrawal recorded"**. That member's lots are then blocked from new evidence packs.
6. Open `/coop/evidence`. ✓ The access log lists every exporter trace, pack generation and importer download of this cooperative's plot data.

---

## Flow 9: The exporter traces a lot, then builds and signs an evidence pack

**Who:** `daniel@kahawa-export.example`.

1. Sign in. ✓ You land on `/exporter`, which shows EUDR readiness for purchased lots.
2. Open **Trace a lot**, type `AA-26-121`, then click **Trace**.
3. The trace page should show:
   - ✓ The heading **"1,000 kg traced to N plots, M farmers"** (the walkthrough showed 86 plots and 70 farmers).
   - ✓ The chain of custody: sale, graded lot, mill, parchment lot, deliveries, plots.
   - ✓ Three mass-balance checks.
   - ✓ The map and the contributing plots table.
   - ✓ A new row in the cooperative's access log (Flow 8 step 6).
4. Click **Build evidence pack**. ✓ `/exporter/packs/new` opens with AA-26-121 ticked at 1000 kg and marked **EUDR ready**.
   - Lots that aren't ready show the reason, for example "2 plots not geolocated".
5. Fill **Shipment and EU operator**:
   - **Shipment ref:** `SHP-0402`
   - **Container:** `MSKU 718204 3`
   - **Route:** `Mombasa to Rotterdam`
   - **EU operator (importer):** `Van Rees Koffie B.V.`
   - **Country:** `NL`
   - **Contact email:** an address of your choice
6. Click **Create draft pack**.
7. ✓ A toast says **"DDP-… created as a draft"**. The pack page shows six ✓ EUDR requirements: geolocation, polygons over 4 ha, deforestation-free after 31 Dec 2020, consent, mass balance, legality.
8. Tick the declaration (**"I confirm this information is accurate…"**), then click **Send me a signing code**.
9. ✓ A toast says **"Signing code sent"** and shows the code in a local build.
10. Type the 6 digits, then click **Generate & sign**.
11. ✓ A toast says **"Pack generated and signed"** and gives the verification code `<XXXX-XXXX-XXXX>`. The page then shows:
    - **Signed `<date time>`**.
    - **Files**, each with its size and SHA-256:

      | File | Description |
      |---|---|
      | `evidence_summary.pdf` | 5 pages |
      | `certificate.pdf` | 1 page |
      | `batch_labels.pdf` | 40 × 50 mm QR label per graded lot |
      | `batch_qr.png` | Scannable QR image for sticker artwork |
      | `plots.geojson` | |
      | `suppliers.csv` | |
      | `mass_balance.csv` | |
      | `eo_evidence.csv` | |
      | `manifest.json` | |

    - **Download all (.zip)**.
    - **Scan to verify**: the QR, the code, the certificate `MZ-CERT-…`, and **Open verification page**. Click **Print 40×50 labels** and choose the USB X Printer in the dialog (install its driver first; the web app prints through the operating system rather than talking to USB directly), with paper 40 × 50 mm, scale 100% and margins none;
 stick one label per batch. `batch_labels.pdf` contains the same exact-size labels for another computer. Scanning any label opens the verification page and shows every lot in the pack. Set `NEXT_PUBLIC_APP_URL` to the public origin before signing, or the QR will encode `http://localhost:3000`.
    - **Share with the EU operator**: a share link `/p/<token>` with **Copy link**, and **DDS reference: Not reported yet**.
12. Click a file. It downloads; it doesn't open a page.

**Must not happen:**
- Signing with a wrong or expired code.
- Signing without the declaration ticked.
- Signing while any lot is not ready (see Flow 13).

---

## Flow 10: Public verification (what the QR opens)

**Who:** anyone, with no account (customs, an importer, an auditor).

1. Open `/verify/<code>` from Flow 9. This is the same URL the QR encodes. You can also enter the code by hand at `/verify`.
2. ✓ The page says **"Authentic and current"**, then lists issued by, issued to, product (Green coffee · HS 0901 11 · kg · Kenya), lots, plots, certificate, signed by and when, and DDS status.
3. ✓ No farmer names, IDs or phone numbers appear anywhere.
4. Drop the genuine `plots.geojson` into **Check a file you received**. ✓ It shows **"✓ Matches plots.geojson issued by …"** and the SHA-256. The file is hashed in the browser and never uploaded.
5. Change one character in that file and drop it again. ✓ It shows **"✕ No match. This file was changed after it was issued, or wasn't issued through Mizizi Trace."**
6. Open `/verify/AAAA-BBBB-CCCC`, a code that doesn't exist. ✓ A red **Not verified** banner says no document has that code. Drafts show the same banner, because only signed packs verify.

---

## Flow 11: The EU importer's share page

**Who:** the EU operator, with no account.

1. Open the share link `/p/<token>` from Flow 9.
2. The page should show:
   - ✓ **"Shared by Kahawa Export Ltd"**.
   - ✓ The heading "Green coffee · 1,000 kg · 1 lot · Kenya".
   - ✓ Stat cards: plots (points and polygons), production window, deforestation checks N/N, and HS code 0901 11.
    - ✓ The map, the eight files with download buttons, and **Download all (.zip)**.

3. Download a file. ✓ The download is logged, and the cooperative sees it in its access log.
4. Under **Report your DDS reference**, enter e.g. `26NLUSA8KX2Q4T` and click **Send**.
5. ✓ A toast says **"Thank you. The exporter and cooperatives can now see the DDS is filed."**
6. Reload `/verify/<code>`. ✓ **DDS (filed by the operator)** now shows the reference. The exporter's pack page shows it too.

---

## Flow 12: New version and a superseded document

**Who:** Daniel.

1. On a signed pack (seeded **DDP-0391 v2**, or the pack from Flow 9), click **New version**.
2. ✓ A toast says **"New version started"**, and a new draft vN+1 opens. **History** lists both versions.
3. Sign the new version (Flow 9 steps 8 to 11).
4. Open the **old** version's verify URL. ✓ An amber banner reads **"Superseded: don't rely on this copy"** and names the replacing version. The old files still match by hash, labelled superseded.

---

## Flow 13: A blocked pack (the readiness gate)

**Who:** Daniel.

1. Go to `/exporter/packs/new` and tick **AA-26-119**. It's seeded with "2 plots not geolocated".
2. ✓ The lot shows the blocker. Create the draft anyway.
3. ✓ On the pack page, the requirements panel is titled **"Not ready to sign"**, the failing line gives its reason, and signing is blocked with that reason.
4. Fix it on the cooperative side: as Jane, map the two plots in Flow 8 and mark them clear. Back as Daniel, reload the pack. ✓ The requirement is ✓ and the pack can be signed.

**Must not happen:** any route that signs a pack with a missing geolocation, polygon, check or consent, or with an unreconciled mass balance. The server action enforces this, not only the UI.

---

## Flow 14: Live SMS with one phone (the demo)

**Needs:** Africa's Talking credentials in `src/server/.env`, with `SMS_MODE=demo` and `SMS_ALLOWLIST=<your number>`. See [`src/server/README.md`](../src/server/README.md).

1. Reseed with your number on Wanjiku Kamau:

   ```bash
   SEED_DEMO_PHONE=+2547… pnpm db:reset
   ```

2. Start both processes, and **only one** server:

   ```bash
   pnpm server:dev   # waits for SMS
   pnpm dev          # the web app
   ```

3. Check that `curl localhost:4010/health` shows `"mode":"demo"`, `"allowlist":1`, and `"api":"bulk"` (production) or `"api":"legacy"` (sandbox).
4. As Mary, record a delivery for **GK-04127** (Flow 3).
   - ✓ The toast says "SMS receipt queued for sending".
   - ✓ Within a second or two, your phone gets "Gikanda: Umepeleka `<kg>`kg cherry leo, Kagumoini Factory … Risiti KG-26-…".
5. As Jane, open `/coop/sms`. ✓ The top message reads "Delivery receipt · sent · KES 0.8000".
6. Approve and send PR-0112 (Flow 7b).
   - ✓ You get one payout statement, "Umelipwa KES … Lot P-26-117 …".
   - ✓ The other members' statements show "not sent: Demo mode: number not on SMS_ALLOWLIST". Nobody else is texted.

**If an SMS fails,** the reason appears on `/coop/sms`:
- `401`: wrong key, or a key/username mismatch (a sandbox key needs `AT_USERNAME=sandbox`).
- `406`: the phone blocks promotional SMS. On Safaricom, dial `*456#`, then 9, then 5, and re-enable them.
- "Port 4010 already in use": a second server is running. Stop it with `lsof -ti tcp:4010 | xargs kill`.

---

## Responsive check (every flow)

Run every flow at these widths:

- **1440 px:** the sidebar is open.
- **820 px:** tablet. The sidebar collapses and grids stack.
- **390 px:** phone browser.

✓ At every width:
- there's no horizontal page scroll;
- tables scroll inside their own panel;
- dialogs fit on screen.

There are no known exceptions. The verify page's file-match line used to overflow, and it now wraps.
