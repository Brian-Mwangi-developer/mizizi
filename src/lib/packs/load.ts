import { and, eq, inArray } from "drizzle-orm";
import type { DB } from "@/db";
import { delivery, evidencePack, factory, farmer, gradedLot, lotDelivery, organization, outturn, packItem, parchmentLot, plot, sale } from "@/db/schema";
import { decodeAnalysis } from "@/lib/eo/analysis";
import { eoEvidenceForPlots, eoEvidenceFromAnalysis, type EoEvidence } from "@/lib/eo/evidence";
import { attribute, checkCherryToParchment, checkParchmentToClean, checkSalesWithinGraded, mergeAttributions, type DeliveryInLot } from "@/lib/lineage";
import type { MassEdge, PackData, PackLot, PackPlot } from "./types";

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Everything the lineage of one parchment lot needs: its deliveries with plot and farmer. */
export async function parchmentDeliveries(db: DB, parchmentLotId: string) {
  return db
    .select({
      deliveryId: delivery.id,
      receiptNo: delivery.receiptNo,
      farmerId: delivery.farmerId,
      plotId: delivery.plotId,
      kgCherry: lotDelivery.kgCherry,
      deliveredAt: delivery.deliveredAt,
      recordedBy: delivery.recordedBy,
    })
    .from(lotDelivery)
    .innerJoin(delivery, eq(delivery.id, lotDelivery.deliveryId))
    .where(eq(lotDelivery.lotId, parchmentLotId));
}

export type SaleLineage = Awaited<ReturnType<typeof saleLineage>>;

/** Trace one sale (or a part of it) back to plots. */
export async function saleLineage(db: DB, saleId: string, kgOverride?: number) {
  const [row] = await db
    .select({ sale, graded: gradedLot, outturn, parchment: parchmentLot, factory, coop: organization })
    .from(sale)
    .innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId))
    .innerJoin(outturn, eq(outturn.id, gradedLot.outturnId))
    .innerJoin(parchmentLot, eq(parchmentLot.id, gradedLot.parchmentLotId))
    .innerJoin(factory, eq(factory.id, parchmentLot.factoryId))
    .innerJoin(organization, eq(organization.id, sale.orgId))
    .where(eq(sale.id, saleId));
  if (!row) return null;
  const [dels, allGraded, gradedSales] = await Promise.all([
    parchmentDeliveries(db, row.parchment.id),
    db.select().from(gradedLot).where(eq(gradedLot.outturnId, row.outturn.id)),
    db.select().from(sale).where(eq(sale.gradedLotId, row.graded.id)),
  ]);
  const kgClean = kgOverride ?? row.sale.kgClean;
  const inLot: DeliveryInLot[] = dels.map((d) => ({ ...d, deliveredAt: new Date(d.deliveredAt) }));
  const attributions = attribute(kgClean, inLot);
  const cherryKg = inLot.reduce((s, d) => s + d.kgCherry, 0);
  const outturnCleanKg = allGraded.reduce((s, g) => s + g.kgClean, 0);
  const dates = inLot.map((d) => d.deliveredAt.getTime());
  return {
    ...row,
    kgClean,
    deliveries: dels,
    attributions,
    allGraded,
    gradedSales,
    cherryKg,
    outturnCleanKg,
    productionFrom: dates.length ? iso(new Date(Math.min(...dates))) : null,
    productionTo: dates.length ? iso(new Date(Math.max(...dates))) : null,
    farmers: new Set(dels.map((d) => d.farmerId)).size,
    checks: {
      cherryParchment: checkCherryToParchment(cherryKg, row.parchment.parchmentKg, row.factory.cherryToParchment, row.factory.tolerance),
      parchmentClean: checkParchmentToClean(row.parchment.parchmentKg ?? 0, outturnCleanKg),
      sales: checkSalesWithinGraded(row.graded.kgClean, gradedSales.map((s) => s.kgClean)),
    },
  };
}

/** Plot details for a set of plot ids, with the farmer's consent. */
export async function plotsWithConsent(db: DB, plotIds: string[]) {
  if (!plotIds.length) return [];
  return db
    .select({ plot, consent: farmer.consentPlotSharing, farmerName: farmer.name, memberNo: farmer.memberNo })
    .from(plot)
    .innerJoin(farmer, eq(farmer.id, plot.farmerId))
    .where(inArray(plot.id, plotIds));
}

/** Assemble everything needed to write a pack's files. */
export async function loadPackData(db: DB, packId: string, appUrl: string): Promise<PackData> {
  const [pack] = await db.select().from(evidencePack).where(eq(evidencePack.id, packId));
  if (!pack) throw new Error("Pack not found");
  const [exporter] = await db.select().from(organization).where(eq(organization.id, pack.orgId));
  const items = await db.select().from(packItem).where(eq(packItem.packId, packId));
  const [prev] = pack.supersedesId ? await db.select({ code: evidencePack.code, version: evidencePack.version }).from(evidencePack).where(eq(evidencePack.id, pack.supersedesId)) : [];
  const lineages = (await Promise.all(items.map((i) => saleLineage(db, i.saleId, i.kgClean)))).filter((x): x is NonNullable<typeof x> => !!x);

  const merged = mergeAttributions(lineages.map((l) => l.attributions));
  const plotRows = await plotsWithConsent(db, merged.map((a) => a.plotId));
  const plotById = new Map(plotRows.map((r) => [r.plot.id, r]));
  const lotsByPlot = new Map<string, Set<string>>();
  for (const l of lineages) for (const a of l.attributions) (lotsByPlot.get(a.plotId) ?? lotsByPlot.set(a.plotId, new Set()).get(a.plotId)!).add(l.graded.code);

  const plots: PackPlot[] = merged.map((a) => {
    const r = plotById.get(a.plotId)!;
    return {
      code: r.plot.code,
      geometryType: r.plot.geometryType,
      lat: r.plot.lat,
      lon: r.plot.lon,
      polygon: r.plot.polygon ?? null,
      areaHa: r.plot.areaHa,
      kgClean: a.kgClean,
      checkStatus: r.plot.checkStatus,
      checkSource: r.plot.checkSource,
      checkedOn: r.plot.checkedOn,
      productionFrom: iso(a.firstDelivery),
      productionTo: iso(a.lastDelivery),
      lots: [...(lotsByPlot.get(a.plotId) ?? [])],
      consent: r.consent,
    };
  });

  const lots: PackLot[] = lineages.map((l) => ({
    saleCode: l.sale.code,
    gradedCode: l.graded.code,
    grade: l.graded.grade,
    kgClean: l.kgClean,
    gradedKg: l.graded.kgClean,
    channel: l.sale.channel,
    soldOn: l.sale.soldOn,
    priceUsdPerKg: l.sale.priceUsdPerKg,
    coop: { name: l.coop.name, registrationNo: l.coop.registrationNo, licenceNo: l.coop.licenceNo, licenceType: l.coop.licenceType, county: l.coop.county },
    parchmentCode: l.parchment.code,
    factoryName: l.factory.name,
    millName: l.outturn.millName,
    outturnNo: l.outturn.statementNo,
    milledOn: l.outturn.milledOn,
    cherryKg: l.cherryKg,
    parchmentKg: l.parchment.parchmentKg ?? 0,
    outturnCleanKg: l.outturnCleanKg,
    deliveries: l.deliveries.length,
    farmers: l.farmers,
    plots: l.attributions.length,
    productionFrom: l.productionFrom ?? "",
    productionTo: l.productionTo ?? "",
    checks: l.checks,
  }));

  const edges: MassEdge[] = [];
  const seenParchment = new Set<string>();
  for (const l of lineages) {
    if (!seenParchment.has(l.parchment.id)) {
      seenParchment.add(l.parchment.id);
      for (const d of l.deliveries) edges.push({ edgeId: `pool:${d.receiptNo}`, from: d.receiptNo, to: l.parchment.code, event: "pool", kgIn: d.kgCherry, kgOut: d.kgCherry, at: iso(new Date(d.deliveredAt)), by: "cooperative" });
      for (const g of l.allGraded) edges.push({ edgeId: `outturn:${g.code}`, from: l.parchment.code, to: g.code, event: "outturn", kgIn: l.parchment.parchmentKg ?? 0, kgOut: g.kgClean, at: l.outturn.milledOn, by: l.outturn.millName });
    }
    for (const sl of l.gradedSales) edges.push({ edgeId: `sale:${sl.code}`, from: l.graded.code, to: sl.code, event: "sale", kgIn: l.graded.kgClean, kgOut: sl.kgClean, at: sl.soldOn, by: sl.buyerName });
    edges.push({ edgeId: `pack:${pack.code}:${l.sale.code}`, from: l.sale.code, to: pack.shipmentRef, event: "pack", kgIn: l.sale.kgClean, kgOut: l.kgClean, at: iso(new Date()), by: exporter.name });
  }
  // Dedupe sale edges when two lots share a graded lot.
  const uniqEdges = [...new Map(edges.map((e) => [e.edgeId, e])).values()];

  const farmersSet = new Set(merged.map((a) => a.farmerId));
  const from = plots.map((p) => p.productionFrom).sort()[0] ?? "";
  const to = plots.map((p) => p.productionTo).sort().at(-1) ?? "";
  const verifyCode = pack.verifyCode ?? "";
  const dynamicEvidence = new Map<string, EoEvidence>();
  for (const a of merged) {
    const r = plotById.get(a.plotId);
    const stored = decodeAnalysis(r?.plot.checkSource);
    if (r && stored) dynamicEvidence.set(r.plot.code, eoEvidenceFromAnalysis(stored.analysis));
  }
  const eoEvidence = new Map<string, EoEvidence>();
  for (const e of eoEvidenceForPlots(plots.map((p) => p.code))) eoEvidence.set(e.plotCode, e);
  for (const [code, evidence] of dynamicEvidence) eoEvidence.set(code, evidence);
  return {
    id: pack.id,
    code: pack.code,
    version: pack.version,
    supersedes: prev ? `${prev.code} v${prev.version}` : null,
    shipmentRef: pack.shipmentRef,
    container: pack.container,
    route: pack.route,
    operator: { name: pack.operatorName, country: pack.operatorCountry },
    exporter: { name: exporter.name, licenceNo: exporter.licenceNo, licenceType: exporter.licenceType, county: exporter.county },
    generatedAt: pack.generatedAt ?? new Date(),
    signedByName: pack.signedByName ?? "",
    verifyCode,
    certificateNo: pack.certificateNo ?? "",
    verifyUrl: `${appUrl.replace(/\/$/, "")}/verify/${verifyCode}`,
    lots,
    plots,
    edges: uniqEdges,
    eoEvidence: [...eoEvidence.values()],
    totals: {
      kg: Math.round(lots.reduce((s, l) => s + l.kgClean, 0) * 100) / 100,
      plots: plots.length,
      farmers: farmersSet.size,
      points: plots.filter((p) => p.geometryType === "point").length,
      polygons: plots.filter((p) => p.geometryType === "polygon").length,
      clear: plots.filter((p) => p.checkStatus === "clear").length,
      consented: plots.filter((p) => p.consent).length,
      productionFrom: from,
      productionTo: to,
    },
  };
}

/** Sales an exporter bought, for building packs. */
export async function exporterSales(db: DB, exporterOrgId: string) {
  return db
    .select({ sale, graded: gradedLot, coop: organization })
    .from(sale)
    .innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId))
    .innerJoin(organization, eq(organization.id, sale.orgId))
    .where(and(eq(sale.buyerOrgId, exporterOrgId)));
}
