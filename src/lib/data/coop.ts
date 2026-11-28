import "server-only";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { accessLog, delivery, factory, farmer, gradedLot, lotDelivery, outturn, parchmentLot, payoutApproval, payoutLine, payoutRun, plot, sale, smsOutbox, user } from "@/db/schema";
import { checkCherryToParchment, readiness, type Readiness } from "@/lib/lineage";

export type LotSummary = {
  id: string;
  code: string;
  status: "collecting" | "drying" | "at_mill" | "milled" | "sold";
  factoryName: string;
  pooledFrom: string | null;
  pooledTo: string | null;
  cherryKg: number;
  parchmentKg: number | null;
  farmers: number;
  deliveries: number;
  mass: ReturnType<typeof checkCherryToParchment>;
  readiness: Readiness;
  hasOutturn: boolean;
  gradedKg: number;
  soldKg: number;
};

/** Every parchment lot of a cooperative with its mass balance and EUDR readiness. */
export async function lotSummaries(orgId: string, onlyIds?: string[]): Promise<LotSummary[]> {
  const lots = await db
    .select({ lot: parchmentLot, factory })
    .from(parchmentLot)
    .innerJoin(factory, eq(factory.id, parchmentLot.factoryId))
    .where(and(eq(parchmentLot.orgId, orgId), onlyIds ? inArray(parchmentLot.id, onlyIds) : undefined))
    .orderBy(desc(parchmentLot.pooledTo));
  if (!lots.length) return [];
  const ids = lots.map((l) => l.lot.id);
  const [agg, plotRows, outs, graded, sold] = await Promise.all([
    db
      .select({ lotId: lotDelivery.lotId, cherry: sql<number>`sum(${lotDelivery.kgCherry})::float`, deliveries: sql<number>`count(*)::int`, farmers: sql<number>`count(distinct ${delivery.farmerId})::int` })
      .from(lotDelivery)
      .innerJoin(delivery, eq(delivery.id, lotDelivery.deliveryId))
      .where(inArray(lotDelivery.lotId, ids))
      .groupBy(lotDelivery.lotId),
    db
      .selectDistinct({ lotId: lotDelivery.lotId, id: plot.id, areaHa: plot.areaHa, geometryType: plot.geometryType, checkStatus: plot.checkStatus, consent: farmer.consentPlotSharing })
      .from(lotDelivery)
      .innerJoin(delivery, eq(delivery.id, lotDelivery.deliveryId))
      .innerJoin(plot, eq(plot.id, delivery.plotId))
      .innerJoin(farmer, eq(farmer.id, plot.farmerId))
      .where(inArray(lotDelivery.lotId, ids)),
    db.select({ lotId: outturn.parchmentLotId }).from(outturn).where(inArray(outturn.parchmentLotId, ids)),
    db.select({ lotId: gradedLot.parchmentLotId, kg: sql<number>`sum(${gradedLot.kgClean})::float` }).from(gradedLot).where(inArray(gradedLot.parchmentLotId, ids)).groupBy(gradedLot.parchmentLotId),
    db
      .select({ lotId: gradedLot.parchmentLotId, kg: sql<number>`sum(${sale.kgClean})::float` })
      .from(sale)
      .innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId))
      .where(inArray(gradedLot.parchmentLotId, ids))
      .groupBy(gradedLot.parchmentLotId),
  ]);
  const byLot = <T extends { lotId: string }>(rows: T[]) => rows.reduce((m, r) => m.set(r.lotId, [...(m.get(r.lotId) ?? []), r]), new Map<string, T[]>());
  const aggM = new Map(agg.map((a) => [a.lotId, a]));
  const plotsM = byLot(plotRows);
  const outsS = new Set(outs.map((o) => o.lotId));
  const gradedM = new Map(graded.map((g) => [g.lotId, g.kg]));
  const soldM = new Map(sold.map((g) => [g.lotId, g.kg]));
  return lots.map(({ lot, factory: f }) => {
    const a = aggM.get(lot.id);
    const cherry = a?.cherry ?? 0;
    return {
      id: lot.id,
      code: lot.code,
      status: lot.status,
      factoryName: f.name,
      pooledFrom: lot.pooledFrom,
      pooledTo: lot.pooledTo,
      cherryKg: cherry,
      parchmentKg: lot.parchmentKg,
      farmers: a?.farmers ?? 0,
      deliveries: a?.deliveries ?? 0,
      mass: checkCherryToParchment(cherry, lot.parchmentKg, f.cherryToParchment, f.tolerance),
      readiness: readiness((plotsM.get(lot.id) ?? []).map((p) => ({ id: p.id, areaHa: p.areaHa, geometryType: p.geometryType, checkStatus: p.checkStatus, farmerConsent: p.consent }))),
      hasOutturn: outsS.has(lot.id),
      gradedKg: gradedM.get(lot.id) ?? 0,
      soldKg: soldM.get(lot.id) ?? 0,
    };
  });
}

export async function coopOverview(orgId: string) {
  const [season] = await db
    .select({ kg: sql<number>`coalesce(sum(${delivery.kgCherry}),0)::float`, n: sql<number>`count(*) filter (where ${delivery.correctsId} is null)::int` })
    .from(delivery)
    .where(eq(delivery.orgId, orgId));
  const [week] = await db
    .select({ kg: sql<number>`coalesce(sum(${delivery.kgCherry}),0)::float` })
    .from(delivery)
    .where(and(eq(delivery.orgId, orgId), sql`${delivery.deliveredAt} > (select max(delivered_at) from delivery where org_id = ${orgId}) - interval '7 days'`));
  const monthly = await db
    .select({ month: sql<string>`to_char(date_trunc('month', ${delivery.deliveredAt} + interval '3 hours'), 'Mon')`, m: sql<string>`date_trunc('month', ${delivery.deliveredAt} + interval '3 hours')`, kg: sql<number>`sum(${delivery.kgCherry})::float` })
    .from(delivery)
    .where(eq(delivery.orgId, orgId))
    .groupBy(sql`2`, sql`1`)
    .orderBy(sql`2`);
  const [linked] = await db
    .select({
      withDeliveries: sql<number>`count(distinct ${delivery.farmerId})::int`,
      linked: sql<number>`count(distinct ${delivery.farmerId}) filter (where exists (select 1 from lot_delivery ld where ld.delivery_id = "delivery"."id"))::int`,
    })
    .from(delivery)
    .where(eq(delivery.orgId, orgId));
  const [plots] = await db
    .select({ total: sql<number>`count(*)::int`, ready: sql<number>`count(*) filter (where ${plot.geometryType} <> 'none' and ${plot.checkStatus} = 'clear')::int`, unmapped: sql<number>`count(*) filter (where ${plot.geometryType} = 'none')::int`, recheck: sql<number>`count(*) filter (where ${plot.checkStatus} = 'recheck')::int` })
    .from(plot)
    .where(eq(plot.orgId, orgId));
  const paid = await db.select({ paidAt: payoutRun.paidAt, lastSaleOn: payoutRun.lastSaleOn }).from(payoutRun).where(and(eq(payoutRun.orgId, orgId), eq(payoutRun.status, "paid")));
  const avgDays = paid.length ? Math.round(paid.reduce((s, r) => s + (r.paidAt!.getTime() - new Date(`${r.lastSaleOn}T00:00:00+03:00`).getTime()) / 86_400_000, 0) / paid.length) : null;
  const waiting = await db
    .select({ run: payoutRun, approvals: sql<number>`(select count(*) from payout_approval pa where pa.run_id = "payout_run"."id")::int`, net: sql<number>`(select coalesce(sum(net_kes),0) from payout_line pl where pl.run_id = "payout_run"."id")::float` })
    .from(payoutRun)
    .where(and(eq(payoutRun.orgId, orgId), eq(payoutRun.status, "awaiting_approval")));
  const lots = await lotSummaries(orgId);
  const [setup] = await db.select({ factories: sql<number>`(select count(*) from factory f where f.org_id = ${orgId})::int`, members: sql<number>`(select count(*) from farmer m where m.org_id = ${orgId})::int` }).from(sql`(select 1) as one`);
  return { season, week, monthly, linked, plots, avgDays, waiting, lots, setup };
}

/** Members with their plots' mapping status, consent and this season's kg. */
export async function memberList(orgId: string) {
  return db
    .select({
      id: farmer.id,
      name: farmer.name,
      memberNo: farmer.memberNo,
      phone: farmer.phone,
      consent: farmer.consentPlotSharing,
      consentAt: farmer.consentAt,
      factory: factory.name,
      plots: sql<number>`(select count(*) from plot p where p.farmer_id = "farmer"."id")::int`,
      unmapped: sql<number>`(select count(*) from plot p where p.farmer_id = "farmer"."id" and p.geometry_type = 'none')::int`,
      recheck: sql<number>`(select count(*) from plot p where p.farmer_id = "farmer"."id" and p.check_status = 'recheck')::int`,
      unchecked: sql<number>`(select count(*) from plot p where p.farmer_id = "farmer"."id" and p.geometry_type <> 'none' and p.check_status in ('unchecked', 'flagged'))::int`,
      kg: sql<number>`(select coalesce(sum(kg_cherry),0) from delivery d where d.farmer_id = "farmer"."id")::float`,
      lastPaid: sql<number | null>`(select pl.net_kes from payout_line pl join payout_run pr on pr.id = pl.run_id where pl.farmer_id = "farmer"."id" and pr.status = 'paid' order by pr.paid_at desc limit 1)::float`,
    })
    .from(farmer)
    .innerJoin(factory, eq(factory.id, farmer.factoryId))
    .where(eq(farmer.orgId, orgId))
    .orderBy(asc(farmer.memberNo));
}

export async function factories(orgId: string) {
  return db.select().from(factory).where(eq(factory.orgId, orgId)).orderBy(asc(factory.name));
}

export async function recentDeliveries(orgId: string, limit = 60) {
  return db
    .select({ d: delivery, farmerName: farmer.name, memberNo: farmer.memberNo, plotCode: plot.code, factory: factory.name, clerk: user.name, lotCode: sql<string | null>`(select pl.code from lot_delivery ld join parchment_lot pl on pl.id = ld.lot_id where ld.delivery_id = "delivery"."id" limit 1)` })
    .from(delivery)
    .innerJoin(farmer, eq(farmer.id, delivery.farmerId))
    .innerJoin(plot, eq(plot.id, delivery.plotId))
    .innerJoin(factory, eq(factory.id, delivery.factoryId))
    .leftJoin(user, eq(user.id, delivery.recordedBy))
    .where(eq(delivery.orgId, orgId))
    .orderBy(desc(delivery.deliveredAt))
    .limit(limit);
}

export async function salesList(orgId: string) {
  return db
    .select({ s: sale, graded: gradedLot, parchmentCode: parchmentLot.code })
    .from(sale)
    .innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId))
    .innerJoin(parchmentLot, eq(parchmentLot.id, gradedLot.parchmentLotId))
    .where(eq(sale.orgId, orgId))
    .orderBy(desc(sale.soldOn), asc(sale.code));
}

export async function payoutRuns(orgId: string) {
  return db
    .select({
      run: payoutRun,
      lotCode: parchmentLot.code,
      lines: sql<number>`(select count(*) from payout_line pl where pl.run_id = "payout_run"."id")::int`,
      net: sql<number>`(select coalesce(sum(net_kes),0) from payout_line pl where pl.run_id = "payout_run"."id")::float`,
      gross: sql<number>`(select coalesce(sum(gross_kes),0) from payout_line pl where pl.run_id = "payout_run"."id")::float`,
      premium: sql<number>`(select coalesce(sum(premium_kes),0) from payout_line pl where pl.run_id = "payout_run"."id")::float`,
      approvals: sql<number>`(select count(*) from payout_approval pa where pa.run_id = "payout_run"."id")::int`,
    })
    .from(payoutRun)
    .innerJoin(parchmentLot, eq(parchmentLot.id, payoutRun.parchmentLotId))
    .where(eq(payoutRun.orgId, orgId))
    .orderBy(desc(payoutRun.createdAt));
}

export async function payoutDetail(orgId: string, runId: string) {
  const [r] = await db.select({ run: payoutRun, lotCode: parchmentLot.code }).from(payoutRun).innerJoin(parchmentLot, eq(parchmentLot.id, payoutRun.parchmentLotId)).where(and(eq(payoutRun.id, runId), eq(payoutRun.orgId, orgId)));
  if (!r) return null;
  const [lines, approvals, sales] = await Promise.all([
    db.select({ l: payoutLine, name: farmer.name, memberNo: farmer.memberNo, phone: farmer.phone }).from(payoutLine).innerJoin(farmer, eq(farmer.id, payoutLine.farmerId)).where(eq(payoutLine.runId, runId)).orderBy(desc(payoutLine.netKes)),
    db.select({ a: payoutApproval, name: user.name, userId: user.id }).from(payoutApproval).innerJoin(user, eq(user.id, payoutApproval.userId)).where(eq(payoutApproval.runId, runId)).orderBy(asc(payoutApproval.approvedAt)),
    db.select({ s: sale, grade: gradedLot.grade }).from(sale).innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId)).where(eq(gradedLot.parchmentLotId, r.run.parchmentLotId)),
  ]);
  return { ...r, lines, approvals, sales };
}

export async function plotsForMap(orgId: string) {
  return db
    .select({ plot, farmerName: farmer.name, memberNo: farmer.memberNo, consent: farmer.consentPlotSharing })
    .from(plot)
    .innerJoin(farmer, eq(farmer.id, plot.farmerId))
    .where(eq(plot.orgId, orgId))
    .orderBy(asc(plot.code));
}

export async function accessLogFor(orgId: string) {
  return db.select().from(accessLog).where(eq(accessLog.coopOrgId, orgId)).orderBy(desc(accessLog.at)).limit(100);
}

export async function smsLog(orgId: string) {
  return db.select().from(smsOutbox).where(eq(smsOutbox.orgId, orgId)).orderBy(desc(smsOutbox.at)).limit(100);
}

/** Deliveries at a factory that haven't been pooled into a lot yet. */
export async function unpooled(orgId: string) {
  return db
    .select({ factoryId: delivery.factoryId, factory: factory.name, n: sql<number>`count(*)::int`, kg: sql<number>`sum(${delivery.kgCherry})::float`, from: sql<Date>`min(${delivery.deliveredAt})`, to: sql<Date>`max(${delivery.deliveredAt})` })
    .from(delivery)
    .innerJoin(factory, eq(factory.id, delivery.factoryId))
    .leftJoin(lotDelivery, eq(lotDelivery.deliveryId, delivery.id))
    .where(and(eq(delivery.orgId, orgId), isNull(lotDelivery.lotId)))
    .groupBy(delivery.factoryId, factory.name);
}

/** Everything shown on one parchment lot's page. */
export async function lotDetail(orgId: string, lotId: string) {
  const [summary] = await lotSummaries(orgId, [lotId]);
  if (!summary) return null;
  const [lot] = await db.select().from(parchmentLot).where(eq(parchmentLot.id, lotId));
  const [out] = await db.select().from(outturn).where(eq(outturn.parchmentLotId, lotId));
  const graded = await db.select().from(gradedLot).where(eq(gradedLot.parchmentLotId, lotId)).orderBy(desc(gradedLot.kgClean));
  const sales = graded.length ? await db.select().from(sale).where(inArray(sale.gradedLotId, graded.map((g) => g.id))).orderBy(asc(sale.code)) : [];
  const contributors = await db
    .select({ farmerId: farmer.id, name: farmer.name, memberNo: farmer.memberNo, consent: farmer.consentPlotSharing, kg: sql<number>`sum(${lotDelivery.kgCherry})::float`, deliveries: sql<number>`count(*)::int` })
    .from(lotDelivery)
    .innerJoin(delivery, eq(delivery.id, lotDelivery.deliveryId))
    .innerJoin(farmer, eq(farmer.id, delivery.farmerId))
    .where(eq(lotDelivery.lotId, lotId))
    .groupBy(farmer.id, farmer.name, farmer.memberNo, farmer.consentPlotSharing)
    .orderBy(desc(sql`sum(${lotDelivery.kgCherry})`));
  const plots = await db
    .selectDistinct({ plot })
    .from(lotDelivery)
    .innerJoin(delivery, eq(delivery.id, lotDelivery.deliveryId))
    .innerJoin(plot, eq(plot.id, delivery.plotId))
    .where(eq(lotDelivery.lotId, lotId));
  const [f] = await db.select().from(factory).where(eq(factory.id, lot.factoryId));
  const run = await db.select().from(payoutRun).where(eq(payoutRun.parchmentLotId, lotId));
  return { summary, lot, factory: f, outturn: out ?? null, graded, sales, contributors, plots: plots.map((p) => p.plot), payout: run[0] ?? null };
}

/** Exporter organisations a cooperative can sell to. */
export async function exporters() {
  const { organization } = await import("@/db/schema");
  return db.select({ id: organization.id, name: organization.name }).from(organization).where(and(eq(organization.kind, "exporter"), eq(organization.status, "approved")));
}

export async function memberDetail(orgId: string, farmerId: string) {
  const [f] = await db.select({ farmer, factory: factory.name }).from(farmer).innerJoin(factory, eq(factory.id, farmer.factoryId)).where(and(eq(farmer.id, farmerId), eq(farmer.orgId, orgId)));
  if (!f) return null;
  const [plots, deliveries, payouts] = await Promise.all([
    db.select().from(plot).where(eq(plot.farmerId, farmerId)).orderBy(asc(plot.code)),
    db
      .select({ d: delivery, plotCode: plot.code, lotCode: sql<string | null>`(select pl.code from lot_delivery ld join parchment_lot pl on pl.id = ld.lot_id where ld.delivery_id = "delivery"."id" limit 1)` })
      .from(delivery)
      .innerJoin(plot, eq(plot.id, delivery.plotId))
      .where(eq(delivery.farmerId, farmerId))
      .orderBy(desc(delivery.deliveredAt))
      .limit(40),
    db.select({ l: payoutLine, run: payoutRun, lotCode: parchmentLot.code }).from(payoutLine).innerJoin(payoutRun, eq(payoutRun.id, payoutLine.runId)).innerJoin(parchmentLot, eq(parchmentLot.id, payoutRun.parchmentLotId)).where(eq(payoutLine.farmerId, farmerId)).orderBy(desc(payoutRun.createdAt)),
  ]);
  return { ...f, plots, deliveries, payouts };
}

/** The next member number in the cooperative's series, e.g. GK-04128. A new cooperative starts at 00001 with its initials. */
export async function suggestMemberNo(orgId: string, orgName: string) {
  const [last] = await db
    .select({ prefix: sql<string>`substring(${farmer.memberNo} from '^([A-Z]+)-')`, n: sql<number>`max(substring(${farmer.memberNo} from '-([0-9]+)$')::int)`, width: sql<number>`max(length(substring(${farmer.memberNo} from '-([0-9]+)$')))` })
    .from(farmer)
    .where(eq(farmer.orgId, orgId))
    .groupBy(sql`1`)
    .orderBy(desc(sql`count(*)`))
    .limit(1);
  if (last?.prefix) return `${last.prefix}-${String((last.n ?? 0) + 1).padStart(last.width ?? 5, "0")}`;
  const initials = orgName.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !/^(the|of|and)$/i.test(w)).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "M";
  return `${initials}-00001`;
}
