import "server-only";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { delivery, evidencePack, farmer, gradedLot, lotDelivery, organization, packDownload, packFile, packItem, parchmentLot, plot, sale } from "@/db/schema";
import { mergeAttributions, readiness } from "@/lib/lineage";
import { saleLineage } from "@/lib/packs/load";

/** Every sale bought by this exporter, with EUDR readiness of its contributing plots. */
export async function purchasedLots(exporterOrgId: string) {
  const rows = await db
    .select({ sale, graded: gradedLot, coop: organization, parchmentCode: parchmentLot.code, parchmentId: parchmentLot.id })
    .from(sale)
    .innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId))
    .innerJoin(parchmentLot, eq(parchmentLot.id, gradedLot.parchmentLotId))
    .innerJoin(organization, eq(organization.id, sale.orgId))
    .where(eq(sale.buyerOrgId, exporterOrgId))
    .orderBy(desc(sale.soldOn));
  if (!rows.length) return [];
  const lotIds = [...new Set(rows.map((r) => r.parchmentId))];
  const plotRows = await db
    .selectDistinct({ lotId: lotDelivery.lotId, id: plot.id, areaHa: plot.areaHa, geometryType: plot.geometryType, checkStatus: plot.checkStatus, consent: farmer.consentPlotSharing, farmerId: farmer.id })
    .from(lotDelivery)
    .innerJoin(delivery, eq(delivery.id, lotDelivery.deliveryId))
    .innerJoin(plot, eq(plot.id, delivery.plotId))
    .innerJoin(farmer, eq(farmer.id, plot.farmerId))
    .where(inArray(lotDelivery.lotId, lotIds));
  const packed = await db
    .select({ saleId: packItem.saleId, code: evidencePack.code, version: evidencePack.version, status: evidencePack.status })
    .from(packItem)
    .innerJoin(evidencePack, eq(evidencePack.id, packItem.packId))
    .where(and(eq(evidencePack.orgId, exporterOrgId), inArray(packItem.saleId, rows.map((r) => r.sale.id))));
  return rows.map((r) => {
    const ps = plotRows.filter((p) => p.lotId === r.parchmentId);
    const pk = packed.filter((p) => p.saleId === r.sale.id && p.status !== "superseded").sort((a, b) => b.version - a.version)[0];
    return {
      ...r,
      plots: ps.length,
      farmers: new Set(ps.map((p) => p.farmerId)).size,
      readiness: readiness(ps.map((p) => ({ id: p.id, areaHa: p.areaHa, geometryType: p.geometryType, checkStatus: p.checkStatus, farmerConsent: p.consent }))),
      pack: pk ?? null,
    };
  });
}

/** Find what an ID refers to: a graded lot, sale, parchment lot, shipment, container or pack code. */
export async function findTraceTarget(exporterOrgId: string, q: string) {
  const t = q.trim().toUpperCase();
  if (!t) return null;
  const bySale = await db
    .select({ id: sale.id })
    .from(sale)
    .innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId))
    .innerJoin(parchmentLot, eq(parchmentLot.id, gradedLot.parchmentLotId))
    .where(and(eq(sale.buyerOrgId, exporterOrgId), or(ilike(sale.code, t), ilike(gradedLot.code, t), ilike(parchmentLot.code, t))))
    .limit(5);
  if (bySale.length) return { kind: "sales" as const, saleIds: bySale.map((s) => s.id) };
  const [pack] = await db
    .select({ id: evidencePack.id })
    .from(evidencePack)
    .where(and(eq(evidencePack.orgId, exporterOrgId), or(ilike(evidencePack.code, t), ilike(evidencePack.shipmentRef, t), ilike(evidencePack.container, t))))
    .orderBy(desc(evidencePack.version))
    .limit(1);
  if (pack) {
    const items = await db.select({ saleId: packItem.saleId }).from(packItem).where(eq(packItem.packId, pack.id));
    return { kind: "pack" as const, packId: pack.id, saleIds: items.map((i) => i.saleId) };
  }
  return null;
}

/** Full trace of a set of sales: chain, attributions merged by plot, plots for the map. */
export async function traceSales(saleIds: string[]) {
  const lineages = (await Promise.all(saleIds.map((id) => saleLineage(db, id)))).filter((x): x is NonNullable<typeof x> => !!x);
  const merged = mergeAttributions(lineages.map((l) => l.attributions));
  const plotRows = merged.length
    ? await db.select({ plot, consent: farmer.consentPlotSharing, farmerName: farmer.name, memberNo: farmer.memberNo }).from(plot).innerJoin(farmer, eq(farmer.id, plot.farmerId)).where(inArray(plot.id, merged.map((m) => m.plotId)))
    : [];
  const byId = new Map(plotRows.map((p) => [p.plot.id, p]));
  const plots = merged.map((a) => ({ ...a, ...byId.get(a.plotId)! }));
  return {
    lineages,
    plots,
    readiness: readiness(plots.map((p) => ({ id: p.plot.id, areaHa: p.plot.areaHa, geometryType: p.plot.geometryType, checkStatus: p.plot.checkStatus, farmerConsent: p.consent }))),
    kg: lineages.reduce((a, l) => a + l.kgClean, 0),
    farmers: new Set(plots.map((p) => p.farmerId)).size,
  };
}

export async function packList(exporterOrgId: string) {
  return db
    .select({
      pack: evidencePack,
      kg: sql<number>`(select coalesce(sum(kg_clean),0) from pack_item pi where pi.pack_id = "evidence_pack"."id")::float`,
      lots: sql<number>`(select count(*) from pack_item pi where pi.pack_id = "evidence_pack"."id")::int`,
      downloads: sql<number>`(select count(*) from pack_download pd where pd.pack_id = "evidence_pack"."id")::int`,
    })
    .from(evidencePack)
    .where(eq(evidencePack.orgId, exporterOrgId))
    .orderBy(desc(evidencePack.createdAt));
}

export async function packDetail(exporterOrgId: string, packId: string) {
  const [pack] = await db.select().from(evidencePack).where(and(eq(evidencePack.id, packId), eq(evidencePack.orgId, exporterOrgId)));
  if (!pack) return null;
  const [items, files, downloads, versions] = await Promise.all([
    db.select({ item: packItem, sale, gradedCode: gradedLot.code, gradedKg: gradedLot.kgClean, coop: organization.name }).from(packItem).innerJoin(sale, eq(sale.id, packItem.saleId)).innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId)).innerJoin(organization, eq(organization.id, sale.orgId)).where(eq(packItem.packId, packId)),
    db.select({ name: packFile.name, mime: packFile.mime, sha256: packFile.sha256, size: packFile.size }).from(packFile).where(eq(packFile.packId, packId)),
    db.select().from(packDownload).where(eq(packDownload.packId, packId)).orderBy(desc(packDownload.at)),
    db.select({ id: evidencePack.id, version: evidencePack.version, status: evidencePack.status, generatedAt: evidencePack.generatedAt }).from(evidencePack).where(and(eq(evidencePack.orgId, exporterOrgId), eq(evidencePack.code, pack.code))).orderBy(asc(evidencePack.version)),
  ]);
  return { pack, items, files, downloads, versions };
}

export const packByShareToken = async (token: string) => (await db.select().from(evidencePack).where(eq(evidencePack.shareToken, token)))[0] ?? null;
export const packByVerifyCode = async (code: string) => (await db.select().from(evidencePack).where(eq(evidencePack.verifyCode, code.trim().toUpperCase())))[0] ?? null;
