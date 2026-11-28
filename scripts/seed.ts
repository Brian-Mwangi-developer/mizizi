/**
 * Seeds a realistic 2026 coffee season so every screen has something true to show.
 * Run with `pnpm db:seed` (part of `pnpm setup:local`). Re-running wipes the sample data first.
 *
 * All names, numbers, licence references and coordinates are sample data.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

import { hashPassword } from "better-auth/crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import { eq, sql as dsql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import type { DB } from "../src/db";
import { generatePack, logPackAccess } from "../src/lib/packs/generate";
import { payoutLines } from "../src/lib/lineage";

const S = schema;
const client = postgres(process.env.DATABASE_URL!, { max: 4 });
const db = drizzle(client, { schema, casing: "snake_case" }) as unknown as DB;
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const PASSWORD = process.env.SEED_PASSWORD ?? "Mizizi.Demo.2026";

// Deterministic randomness so every machine gets the same season.
let seed = 20261128;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
const between = (a: number, b: number) => a + rnd() * (b - a);
const r2 = (n: number) => Math.round(n * 100) / 100;
const uuid = () => crypto.randomUUID();
const day = (m: number, d: number, h = 7, min = 0) => new Date(Date.UTC(2026, m - 1, d, h - 3, min)); // EAT = UTC+3
const iso = (d: Date) => new Date(d.getTime() + 3 * 3600_000).toISOString().slice(0, 10); // calendar date in EAT

const FIRST = ["Wanjiku", "Joseph", "Mary", "Peter", "Grace", "John", "Esther", "Samuel", "Lucy", "David", "Jane", "James", "Faith", "Paul", "Ruth", "Francis", "Margaret", "Stephen", "Alice", "Charles", "Nancy", "George", "Anne", "Daniel", "Rose", "Simon", "Catherine", "Moses", "Beatrice", "Patrick", "Agnes", "Michael", "Tabitha", "Joel", "Eunice", "Kennedy", "Mercy", "Isaac", "Hellen", "Benson"];
const LAST = ["Kamau", "Ndegwa", "Wambui", "Maina", "Wanjiru", "Mwangi", "Njeri", "Kariuki", "Gitau", "Muthoni", "Kimani", "Wairimu", "Njoroge", "Nyambura", "Macharia", "Wangari", "Githinji", "Muriuki", "Waweru", "Gachanja", "Mugo", "Karanja", "Ndirangu", "Wachira", "Mathenge", "Kinyua", "Gathoni", "Murage", "Nderitu", "Wahome"];

async function wipe() {
  await db.execute(dsql`TRUNCATE TABLE pack_download, pack_file, pack_item, sign_code, evidence_pack, access_log, sms_outbox, payout_line, payout_approval, payout_run, sale, graded_lot, outturn, lot_delivery, parchment_lot, delivery, plot, farmer, factory, invitation, member, organization, session, account, verification, "user" CASCADE`);
}

async function makeUser(name: string, email: string) {
  const id = uuid();
  const now = new Date();
  await db.insert(S.user).values({ id, name, email, emailVerified: true, createdAt: now, updatedAt: now });
  await db.insert(S.account).values({ id: uuid(), accountId: id, providerId: "credential", userId: id, password: await hashPassword(PASSWORD), createdAt: now, updatedAt: now });
  return id;
}

async function makeOrg(o: { name: string; slug: string; kind: "cooperative" | "exporter"; status: "approved" | "pending"; registrationNo?: string; county: string; licenceType: string; licenceNo?: string }) {
  const id = uuid();
  await db.insert(S.organization).values({ id, createdAt: day(1, 15), ...o });
  return id;
}
const addMember = (organizationId: string, userId: string, role: string) => db.insert(S.member).values({ id: uuid(), organizationId, userId, role, createdAt: day(1, 15) });

type FarmerRow = typeof S.farmer.$inferInsert & { id: string };
type PlotRow = typeof S.plot.$inferInsert & { id: string };

/** Farmers with plots around a factory. `unmapped` plots have no geometry; some are flagged for re-check. */
function makeFarmers(orgId: string, factoryId: string, prefix: string, startNo: number, n: number, centre: [number, number], o: { unmapped?: number; recheck?: number; noConsent?: number }) {
  const farmers: FarmerRow[] = [];
  const plots: PlotRow[] = [];
  for (let i = 0; i < n; i++) {
    const id = uuid();
    const memberNo = `${prefix}-${String(startNo + i).padStart(5, "0")}`;
    const consent = i >= (o.noConsent ?? 0);
    farmers.push({ id, orgId, factoryId, memberNo, name: `${pick(FIRST)} ${pick(LAST)}`, phone: `+2547${String(10000000 + Math.floor(rnd() * 89999999)).slice(0, 8)}`, idLast4: String(1000 + Math.floor(rnd() * 8999)), consentPlotSharing: consent, consentAt: consent ? day(3, 3 + (i % 20)) : null, consentLending: rnd() < 0.2 });
    const nPlots = rnd() < 0.25 ? 2 : 1;
    for (let k = 0; k < nPlots; k++) {
      const big = rnd() < 0.04;
      const areaHa = r2(big ? between(4.3, 6.8) : between(0.3, 2.6));
      const lat = centre[0] + between(-0.03, 0.03);
      const lon = centre[1] + between(-0.035, 0.035);
      const unmapped = i < (o.unmapped ?? 0) && k === 0;
      const recheck = !unmapped && i >= n - (o.recheck ?? 0) && k === 0;
      let polygon: [number, number][] | null = null;
      if (big && !unmapped) {
        const side = Math.sqrt(areaHa * 10000) / 111320;
        const pts: [number, number][] = [0, 1, 2, 3, 4].map((j) => {
          const a = (j / 5) * Math.PI * 2 + between(-0.2, 0.2);
          const rr = side * 0.62 * between(0.85, 1.15);
          return [r6(lon + Math.cos(a) * rr), r6(lat + Math.sin(a) * rr)];
        });
        polygon = [...pts, pts[0]];
      }
      plots.push({
        id: uuid(),
        orgId,
        farmerId: id,
        code: `${memberNo}-${"AB"[k]}`,
        name: k === 0 ? "Main block" : pick(["River block", "Upper block", "Hill block"]),
        areaHa,
        geometryType: unmapped ? "none" : polygon ? "polygon" : "point",
        lat: unmapped ? null : r6(lat),
        lon: unmapped ? null : r6(lon),
        polygon,
        checkStatus: unmapped ? "unchecked" : recheck ? "recheck" : "clear",
        checkSource: unmapped ? null : "EU Forest Observatory (2020 baseline)",
        checkedOn: unmapped ? null : iso(day(recheck ? 11 : 9, recheck ? 20 : 10 + (i % 15))),
        mappedBy: unmapped ? null : pick(["Field officer · GPS", "Field officer · GPS walk", "Co-op survey 2025"]),
      });
    }
  }
  return { farmers, plots };
}
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Deliveries every 2 to 4 days per farmer between two dates. */
function makeDeliveries(orgId: string, factoryId: string, prefix: string, farmers: FarmerRow[], plots: PlotRow[], from: Date, to: Date, clerk: string, counter: { n: number }) {
  const out: (typeof S.delivery.$inferInsert & { id: string })[] = [];
  for (const f of farmers) {
    const fp = plots.filter((p) => p.farmerId === f.id);
    let t = from.getTime() + rnd() * 2 * 86_400_000;
    while (t <= to.getTime()) {
      const d = new Date(t);
      d.setUTCHours(4 + Math.floor(rnd() * 6), Math.floor(rnd() * 60));
      out.push({ id: uuid(), orgId, factoryId, farmerId: f.id, plotId: pick(fp).id, receiptNo: `${prefix}-26-${String(++counter.n).padStart(6, "0")}`, kgCherry: r2(between(18, 72)), quality: rnd() < 0.9 ? "ripe" : "some_green", deliveredAt: d, recordedBy: clerk });
      t += (2 + Math.floor(rnd() * 3)) * 86_400_000;
    }
  }
  return out;
}

async function insertMany<T extends Record<string, unknown>>(table: Parameters<typeof db.insert>[0], rows: T[], size = 500) {
  for (let i = 0; i < rows.length; i += size) await db.insert(table).values(rows.slice(i, i + size) as never);
}

/** Pool deliveries into a parchment lot, then optionally mill, grade and sell. */
async function makeLot(o: {
  orgId: string;
  factoryId: string;
  code: string;
  ratio: number;
  deliveries: { id: string; kgCherry: number; deliveredAt: Date }[];
  from: Date;
  to: Date;
  status: "collecting" | "drying" | "at_mill" | "milled" | "sold";
  parchmentFactor?: number; // 1 = exactly at ratio
  mill?: { name: string; statementNo: string; on: Date; yield: number; grades: [string, number][] };
  recorder: string;
}) {
  const id = uuid();
  const pool = o.deliveries.filter((d) => d.deliveredAt >= o.from && d.deliveredAt <= o.to);
  const cherry = pool.reduce((s, d) => s + d.kgCherry, 0);
  const parchmentKg = o.status === "collecting" || o.status === "drying" ? null : Math.round((cherry / o.ratio) * (o.parchmentFactor ?? 1));
  await db.insert(S.parchmentLot).values({ id, orgId: o.orgId, factoryId: o.factoryId, code: o.code, status: o.status, parchmentKg, pooledFrom: iso(o.from), pooledTo: iso(o.to), sentToMillOn: o.mill || o.status === "at_mill" ? iso(new Date(o.to.getTime() + 2 * 86_400_000)) : null, millName: o.mill?.name ?? (o.status === "at_mill" ? "Central Dry Mill" : null) });
  await insertMany(S.lotDelivery, pool.map((d) => ({ lotId: id, deliveryId: d.id, kgCherry: d.kgCherry })));
  const graded: Record<string, { id: string; kg: number; code: string }> = {};
  if (o.mill && parchmentKg) {
    const outturnId = uuid();
    await db.insert(S.outturn).values({ id: outturnId, orgId: o.orgId, parchmentLotId: id, millName: o.mill.name, statementNo: o.mill.statementNo, milledOn: iso(o.mill.on), recordedBy: o.recorder });
    const clean = parchmentKg * o.mill.yield;
    for (const [grade, share] of o.mill.grades) {
      const g = { id: uuid(), kg: Math.round(clean * share), code: `${grade}-${o.code.slice(2)}` };
      graded[grade] = g;
      await db.insert(S.gradedLot).values({ id: g.id, orgId: o.orgId, outturnId, parchmentLotId: id, code: g.code, grade, kgClean: g.kg });
    }
  }
  return { id, pool, cherry, parchmentKg, graded };
}

async function main() {
  console.log("Wiping sample data…");
  await wipe();

  console.log("Users and organisations…");
  const u = {
    jane: await makeUser("Jane Muthoni", "jane@gikanda.example"),
    mary: await makeUser("Mary Wairimu", "mary@gikanda.example"),
    samuel: await makeUser("Samuel Kariuki", "samuel@gikanda.example"),
    esther: await makeUser("Esther Njeri", "esther@gikanda.example"),
    wambui: await makeUser("Wambui Gathoni", "wambui@othaya.example"),
    daniel: await makeUser("Daniel Otieno", "daniel@kahawa-export.example"),
    peter: await makeUser("Peter Kamau", "peter@mugaga.example"),
  };
  const gikanda = await makeOrg({ name: "Gikanda Farmers Co-operative Society", slug: "gikanda", kind: "cooperative", status: "approved", registrationNo: "CS/4471", county: "Nyeri", licenceType: "Grower and pulping station licence", licenceNo: "SAMPLE-GP-0418" });
  const othaya = await makeOrg({ name: "Othaya Farmers Society", slug: "othaya", kind: "cooperative", status: "approved", registrationNo: "CS/2210", county: "Nyeri", licenceType: "Grower and pulping station licence", licenceNo: "SAMPLE-GP-0207" });
  const kahawa = await makeOrg({ name: "Kahawa Export Ltd", slug: "kahawa-export", kind: "exporter", status: "approved", registrationNo: "PVT-7XJ2", county: "Nairobi", licenceType: "Coffee dealer licence", licenceNo: "SAMPLE-DL-0112" });
  const mugaga = await makeOrg({ name: "Mugaga Farmers Co-op", slug: "mugaga", kind: "cooperative", status: "pending", registrationNo: "CS/5530", county: "Nyeri", licenceType: "Grower and pulping station licence" });
  await addMember(gikanda, u.jane, "owner");
  await addMember(gikanda, u.mary, "clerk");
  await addMember(gikanda, u.samuel, "committee");
  await addMember(gikanda, u.esther, "committee");
  await addMember(othaya, u.wambui, "owner");
  await addMember(kahawa, u.daniel, "owner");
  await addMember(mugaga, u.peter, "owner");

  console.log("Factories, farmers and plots…");
  const fac = { kag: uuid(), gik: uuid(), ich: uuid(), oth: uuid() };
  await db.insert(S.factory).values([
    { id: fac.kag, orgId: gikanda, name: "Kagumoini Factory", code: "KG", cherryToParchment: 5.4, tolerance: 0.01 },
    { id: fac.gik, orgId: gikanda, name: "Gikanda Factory", code: "GF", cherryToParchment: 5.3, tolerance: 0.01 },
    { id: fac.ich, orgId: gikanda, name: "Ichamama Factory", code: "IC", cherryToParchment: 5.5, tolerance: 0.012 },
    { id: fac.oth, orgId: othaya, name: "Othaya Central Factory", code: "OC", cherryToParchment: 5.4, tolerance: 0.01 },
  ]);
  const kag = makeFarmers(gikanda, fac.kag, "GK", 4128, 70, [-0.4211, 36.9874], {});
  const gik = makeFarmers(gikanda, fac.gik, "GK", 3300, 50, [-0.4012, 36.9551], { unmapped: 2, recheck: 3 });
  const ich = makeFarmers(gikanda, fac.ich, "GK", 1900, 40, [-0.4436, 37.0121], { unmapped: 6, noConsent: 3 });
  const oth = makeFarmers(othaya, fac.oth, "OT", 2200, 45, [-0.5501, 36.9442], { unmapped: 7 });
  // A recognisable member for walkthroughs.
  kag.farmers[0].name = "Wanjiku Kamau";
  kag.farmers[0].memberNo = "GK-04127";
  // For live SMS demos: put the presenter's own number on Wanjiku, so her receipts and statements reach a real phone.
  if (process.env.SEED_DEMO_PHONE) kag.farmers[0].phone = process.env.SEED_DEMO_PHONE.replace(/\s+/g, "").replace(/^0/, "+254").replace(/^254/, "+254");
  kag.plots.filter((p) => p.farmerId === kag.farmers[0].id).forEach((p, i) => (p.code = `GK-04127-${"AB"[i]}`));
  // Satellite-check demo. These coordinates were tested against Whisp (FAO) on 28 Nov 2026:
  // the Mt Kenya forest edge squares return HIGH risk (forest in the EU 2020 map, cleared since);
  // the Aberdares / Mt Kenya edge squares return MORE INFO NEEDED (forest present in 2020).
  // They are seeded as "clear, recorded by hand" so the demo shows the satellite catching what a hand check missed.
  // Kagumoini plots are untouched, so the signed evidence packs stay valid.
  const square = (lat: number, lon: number, d = 0.0007): [number, number][] => [[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]].map(([x, y]) => [r6(x), r6(y)] as [number, number]);
  const demoSpots: { group: typeof ich; at: [number, number] }[] = [
    { group: ich, at: [-0.3, 37.16] }, // high
    { group: ich, at: [-0.3, 37.17] }, // high
    { group: ich, at: [-0.31, 37.15] }, // high
    { group: gik, at: [-0.29, 37.16] }, // more info needed
    { group: gik, at: [-0.32, 37.15] }, // more info needed
    { group: gik, at: [-0.38, 36.8] }, // more info needed
    { group: gik, at: [-0.42, 36.76] }, // more info needed
  ];
  const taken = new Set<string>();
  for (const { group, at } of demoSpots) {
    const pl = group.plots.find((x) => x.geometryType !== "none" && x.checkStatus === "clear" && x.code.endsWith("-A") && !taken.has(x.id));
    if (!pl) continue;
    taken.add(pl.id);
    Object.assign(pl, { geometryType: "polygon", lat: at[0], lon: at[1], polygon: square(at[0], at[1]), areaHa: 2.41, checkSource: "Co-op field visit (recorded by hand)", mappedBy: "Co-op survey 2025" });
  }

  for (const g of [kag, gik, ich, oth]) {
    await insertMany(S.farmer, g.farmers);
    await insertMany(S.plot, g.plots);
  }

  console.log("Deliveries (1 Sep to 27 Nov 2026)…");
  const counter = { n: 0 };
  const start = day(9, 1, 5);
  const end = day(11, 27, 12);
  const dKag = makeDeliveries(gikanda, fac.kag, "KG", kag.farmers, kag.plots, start, end, u.mary, { n: 0 });
  const dGik = makeDeliveries(gikanda, fac.gik, "GF", gik.farmers, gik.plots, day(10, 1, 5), day(11, 20, 12), u.mary, { n: 0 });
  const dIch = makeDeliveries(gikanda, fac.ich, "IC", ich.farmers, ich.plots, day(10, 1, 5), day(11, 15, 12), u.mary, { n: 0 });
  const dOth = makeDeliveries(othaya, fac.oth, "OC", oth.farmers, oth.plots, day(10, 1, 5), day(10, 15, 18), u.wambui, counter);
  // A correction: never edited in place, a new event references the original.
  const wrong = dKag.find((d) => d.farmerId === kag.farmers[1].id)!;
  const correction = { ...wrong, id: uuid(), receiptNo: `${wrong.receiptNo}-C1`, kgCherry: -2.5, correctsId: wrong.id, note: "Scale tare not applied; corrected by clerk the same day", deliveredAt: new Date(wrong.deliveredAt.getTime() + 3600_000) };
  for (const ds of [dKag, dGik, dIch, dOth]) await insertMany(S.delivery, ds);
  await db.insert(S.delivery).values(correction);
  dKag.push(correction);
  console.log(`  ${dKag.length + dGik.length + dIch.length + dOth.length} deliveries`);

  console.log("Lots, outturns, sales…");
  const grades: [string, number][] = [["AA", 0.47], ["AB", 0.36], ["PB", 0.09], ["C", 0.08]];
  const L108 = await makeLot({ orgId: gikanda, factoryId: fac.kag, code: "P-26-108", ratio: 5.4, deliveries: dKag as never, from: day(9, 1, 0), to: day(9, 18, 23), status: "sold", parchmentFactor: 1.003, mill: { name: "Central Dry Mill", statementNo: "OT-2026-5104", on: day(9, 27), yield: 0.805, grades }, recorder: u.jane });
  const L117 = await makeLot({ orgId: gikanda, factoryId: fac.kag, code: "P-26-117", ratio: 5.4, deliveries: dKag as never, from: day(10, 1, 0), to: day(10, 18, 23), status: "sold", parchmentFactor: 0.998, mill: { name: "Central Dry Mill", statementNo: "OT-2026-5531", on: day(10, 27), yield: 0.807, grades }, recorder: u.jane });
  await makeLot({ orgId: gikanda, factoryId: fac.kag, code: "P-26-121", ratio: 5.4, deliveries: dKag as never, from: day(10, 19, 0), to: day(11, 8, 23), status: "at_mill", parchmentFactor: 1.004, recorder: u.jane });
  const L119 = await makeLot({ orgId: gikanda, factoryId: fac.gik, code: "P-26-119", ratio: 5.3, deliveries: dGik as never, from: day(10, 1, 0), to: day(10, 20, 23), status: "sold", parchmentFactor: 0.981, mill: { name: "Central Dry Mill", statementNo: "OT-2026-5560", on: day(10, 30), yield: 0.8, grades: [["AA", 0.44], ["AB", 0.39], ["PB", 0.1], ["C", 0.07]] }, recorder: u.jane });
  await makeLot({ orgId: gikanda, factoryId: fac.ich, code: "P-26-123", ratio: 5.5, deliveries: dIch as never, from: day(10, 1, 0), to: day(11, 15, 23), status: "drying", recorder: u.jane });
  const L098 = await makeLot({ orgId: othaya, factoryId: fac.oth, code: "P-26-098", ratio: 5.4, deliveries: dOth as never, from: day(10, 1, 0), to: day(10, 15, 23), status: "sold", parchmentFactor: 1.001, mill: { name: "Othaya Dry Mill", statementNo: "OT-2026-4418", on: day(10, 24), yield: 0.81, grades }, recorder: u.wambui });

  const saleRow = (orgId: string, g: { id: string; kg: number }, code: string, channel: "nce" | "direct", buyer: [string | null, string], kg: number, price: number, on: Date) => ({ id: uuid(), orgId, gradedLotId: g.id, code, channel, buyerOrgId: buyer[0], buyerName: buyer[1], kgClean: kg, priceUsdPerKg: price, soldOn: iso(on) });
  const K: [string, string] = [kahawa, "Kahawa Export Ltd"];
  const ab117 = L117.graded.AB;
  const abShare = Math.round(ab117.kg * 0.623);
  const sales = {
    s108aa: saleRow(gikanda, L108.graded.AA, "S-26-0790", "nce", [null, "Nairobi Green Coffee Ltd"], L108.graded.AA.kg, 5.95, day(10, 8)),
    s108ab: saleRow(gikanda, L108.graded.AB, "S-26-0791", "nce", [null, "Nairobi Green Coffee Ltd"], L108.graded.AB.kg, 5.3, day(10, 8)),
    s117aa: saleRow(gikanda, L117.graded.AA, "S-26-0841", "nce", K, L117.graded.AA.kg, 6.1, day(11, 5)),
    s117ab: saleRow(gikanda, ab117, "S-26-0842", "nce", K, abShare, 5.4, day(11, 5)),
    s117ab2: saleRow(gikanda, ab117, "S-26-0843", "direct", [null, "Mount Kenya Traders"], ab117.kg - abShare, 5.65, day(11, 6)),
    s117pb: saleRow(gikanda, L117.graded.PB, "S-26-0844", "nce", [null, "Nairobi Green Coffee Ltd"], L117.graded.PB.kg, 5.9, day(11, 5)),
    s119aa: saleRow(gikanda, L119.graded.AA, "S-26-0861", "nce", K, L119.graded.AA.kg, 6.05, day(11, 12)),
    s098aa: saleRow(othaya, L098.graded.AA, "S-26-0512", "direct", K, L098.graded.AA.kg, 6.25, day(11, 3)),
  };
  await db.insert(S.sale).values(Object.values(sales));

  console.log("Payout runs…");
  const rules = { usdToKes: 129.2, millingMarketingPct: 0.08, levyPct: 0.04, premiumUsdPerKg: 0.25, premiumFarmerShare: 0.6 };
  const memberKg = (pool: { farmerId?: string; kgCherry: number }[]) => {
    const m = new Map<string, number>();
    for (const d of pool as { farmerId: string; kgCherry: number }[]) m.set(d.farmerId, (m.get(d.farmerId) ?? 0) + d.kgCherry);
    return [...m.entries()].map(([farmerId, kgCherry]) => ({ farmerId, kgCherry, advanceKes: rnd() < 0.15 ? Math.round(between(300, 1500)) : 0 }));
  };
  const valueUsd = (ss: (typeof sales)[keyof typeof sales][]) => ss.reduce((s, x) => s + x.kgClean * x.priceUsdPerKg, 0);
  const runPaid = uuid();
  await db.insert(S.payoutRun).values({ id: runPaid, orgId: gikanda, code: "PR-0108", parchmentLotId: L108.id, status: "paid", usdToKes: 128.6, millingMarketingPct: 0.08, levyPct: 0.04, premiumUsdPerKg: 0, premiumFarmerShare: 0.6, lastSaleOn: iso(day(10, 8)), paidAt: day(10, 19, 10), approvalsNeeded: 3 });
  const lines108 = payoutLines(valueUsd([sales.s108aa, sales.s108ab]), sales.s108aa.kgClean + sales.s108ab.kgClean, memberKg(L108.pool as never), { ...rules, usdToKes: 128.6, premiumUsdPerKg: 0 });
  await insertMany(S.payoutLine, lines108.map((l) => ({ ...l, runId: runPaid, mpesaStatus: "sent" as const, mpesaRef: `SLK${Math.random().toString(36).slice(2, 9).toUpperCase()}` })));
  for (const who of [u.jane, u.samuel, u.esther]) await db.insert(S.payoutApproval).values({ runId: runPaid, userId: who, approvedAt: day(10, 18, 9) });

  const run117 = uuid();
  await db.insert(S.payoutRun).values({ id: run117, orgId: gikanda, code: "PR-0112", parchmentLotId: L117.id, status: "awaiting_approval", ...rules, lastSaleOn: iso(day(11, 6)), approvalsNeeded: 3 });
  const s117 = [sales.s117aa, sales.s117ab, sales.s117ab2, sales.s117pb];
  const lines117 = payoutLines(valueUsd(s117), s117.reduce((s, x) => s + x.kgClean, 0), memberKg(L117.pool as never), rules);
  await insertMany(S.payoutLine, lines117.map((l, i) => ({ ...l, runId: run117, mpesaStatus: i === 3 ? ("number_check" as const) : ("queued" as const) })));
  await db.insert(S.payoutApproval).values([
    { runId: run117, userId: u.jane, approvedAt: day(11, 26, 8, 12) },
    { runId: run117, userId: u.samuel, approvedAt: day(11, 26, 9, 40) },
  ]);

  console.log("SMS outbox…");
  const lastKag = dKag.filter((d) => !d.correctsId).sort((a, b) => b.deliveredAt.getTime() - a.deliveredAt.getTime()).slice(0, 6);
  await db.insert(S.smsOutbox).values(
    lastKag.map((d) => {
      const f = kag.farmers.find((x) => x.id === d.farmerId)!;
      return { orgId: gikanda, to: f.phone, kind: "receipt" as const, status: "sent" as const, sentAt: d.deliveredAt, at: d.deliveredAt, body: `Gikanda: Umepeleka ${d.kgCherry}kg cherry ${iso(d.deliveredAt)}, Kagumoini. Risiti ${d.receiptNo}. Kosa? Jibu SHIDA.` };
    }),
  );

  console.log("Evidence packs (generating real files)…");
  const packV1 = uuid();
  const packV2 = uuid();
  const base = { orgId: kahawa, code: "DDP-0391", shipmentRef: "SHP-0391", container: "MSCU-892104", route: "Mombasa to Rotterdam", operatorName: "Rotterdam Green Coffee BV", operatorCountry: "NL", operatorEmail: "dds@rgc-coffee.example" };
  await db.insert(S.evidencePack).values({ ...base, id: packV1, version: 1, status: "draft", createdAt: day(11, 20, 10) });
  await db.insert(S.packItem).values([{ packId: packV1, saleId: sales.s117aa.id, kgClean: sales.s117aa.kgClean }, { packId: packV1, saleId: sales.s117ab.id, kgClean: sales.s117ab.kgClean }]);
  await generatePack(db, packV1, { signerId: u.daniel, signerName: "Daniel Otieno", appUrl: APP_URL, now: day(11, 20, 11, 2) });
  // Version 2 after a plot was re-checked: same lots, new files, v1 marked superseded.
  await db.insert(S.evidencePack).values({ ...base, id: packV2, version: 2, supersedesId: packV1, status: "draft", createdAt: day(11, 22, 9) });
  await db.insert(S.packItem).values([{ packId: packV2, saleId: sales.s117aa.id, kgClean: sales.s117aa.kgClean }, { packId: packV2, saleId: sales.s117ab.id, kgClean: sales.s117ab.kgClean }]);
  const v2 = await generatePack(db, packV2, { signerId: u.daniel, signerName: "Daniel Otieno", appUrl: APP_URL, now: day(11, 22, 9, 15) });
  await db.insert(S.packDownload).values({ packId: packV2, file: "all files (zip)", by: "Rotterdam Green Coffee BV", at: day(11, 24, 14, 2) });
  // A draft that can't be generated yet: unmapped plots and a mass balance gap.
  const draft = uuid();
  await db.insert(S.evidencePack).values({ id: draft, orgId: kahawa, code: "DDP-0394", version: 1, status: "draft", shipmentRef: "SHP-0394", container: "MAEU-551207", route: "Mombasa to Hamburg", operatorName: "Hamburger Kaffee Import GmbH", operatorCountry: "DE", operatorEmail: "eudr@hki.example", createdAt: day(11, 25, 15) });
  await db.insert(S.packItem).values([{ packId: draft, saleId: sales.s098aa.id, kgClean: sales.s098aa.kgClean }, { packId: draft, saleId: sales.s119aa.id, kgClean: sales.s119aa.kgClean }]);

  console.log("Access log…");
  const farmers117 = v2.totals.farmers;
  await logPackAccess(db, [
    { coopOrgId: gikanda, actorName: "Kahawa Export Ltd", actorOrgId: kahawa, action: "Opened lineage for purchased lot", subject: "AA-26-117", farmerCount: farmers117, at: day(11, 18, 10, 41) },
    { coopOrgId: gikanda, actorName: "Kahawa Export Ltd", actorOrgId: kahawa, action: "Opened lineage for part lot", subject: "AB-26-117", farmerCount: farmers117, at: day(11, 18, 10, 43) },
    { coopOrgId: gikanda, actorName: "Kahawa Export Ltd", actorOrgId: kahawa, action: "Generated EUDR pack DDP-0391 v2", subject: "AA-26-117, AB-26-117", farmerCount: farmers117, at: day(11, 22, 9, 15) },
    { coopOrgId: gikanda, actorName: "Rotterdam Green Coffee BV", actorOrgId: null as never, action: "Downloaded EUDR pack (plot points only)", subject: "DDP-0391 v2", farmerCount: farmers117, at: day(11, 24, 14, 2) },
  ]);
  await db.insert(S.accessLog).values({ coopOrgId: gikanda, actorName: "Jane Muthoni (co-op)", action: "Corrected delivery weight", subject: correction.receiptNo, farmerCount: 1, basis: "correction", at: correction.deliveredAt });

  const [{ n }] = await db.execute<{ n: number }>(dsql`select count(*)::int as n from pack_file`);
  console.log(`Done. ${n} pack files stored.`);
  console.log(`\nSign in at ${APP_URL}/sign-in with password "${PASSWORD}":`);
  console.log("  Cooperative admin   jane@gikanda.example");
  console.log("  Factory clerk       mary@gikanda.example");
  console.log("  Committee member    samuel@gikanda.example  (last approval on PR-0112: esther@gikanda.example)");
  console.log("  Exporter            daniel@kahawa-export.example");
  console.log("  Pending co-op       peter@mugaga.example");
  console.log(`  Verify page         ${v2.verifyUrl}`);
  await client.end();
}

void eq;
main().catch(async (e) => {
  console.error(e);
  await client.end();
  process.exit(1);
});
