"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { analyzePolygon, encodeAnalysis, normalizePolygon, type EoAnalysis } from "@/lib/eo/analysis";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { accessLog, delivery, factory, farmer, gradedLot, lotDelivery, organization, outturn, parchmentLot, payoutApproval, payoutLine, payoutRun, plot, sale, smsOutbox } from "@/db/schema";
import { checkSalesWithinGraded, payoutLines } from "@/lib/lineage";
import { canApprovePayout, canManageLots, canRecordDelivery } from "@/lib/roles";
import { actionCtx } from "@/lib/session";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });

async function coop(check?: (role: string) => boolean) {
  const ctx = await actionCtx("cooperative");
  if ("error" in ctx) return ctx;
  if (check && !check(ctx.role)) return { error: "Your role can't do that. Ask your cooperative admin." };
  return ctx;
}

/* ───────── Deliveries ───────── */

const deliverySchema = z.object({
  farmerId: z.string().min(1, "Choose the member"),
  plotId: z.string().min(1, "Choose the plot the cherry came from"),
  kgCherry: z.coerce.number().positive("Enter the weight").max(500, "That's more than one delivery can weigh. Check the scale reading."),
  quality: z.enum(["ripe", "some_green", "over_ripe", "rejected"]),
});

/** Two or three letters from a factory name, used only when a factory has no code yet. */
const factoryCodeFrom = (name: string) => {
  const words = name.replace(/factory/i, "").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words.map((w) => w[0]).join("") : (words[0] ?? "FX").slice(0, 2)).slice(0, 3).toUpperCase();
};

/** Receipts read CODE-YY-NNNNNN per factory, e.g. KG-26-002059. Corrections add -C1, -C2 to the original. */
async function nextReceiptNo(factoryId: string, code: string, at: Date) {
  const yy = new Date(at.getTime() + 3 * 3600_000).toISOString().slice(2, 4);
  const pattern = `^${code}-${yy}-([0-9]+)$`;
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(substring(${delivery.receiptNo} from ${pattern})::int), 0)` })
    .from(delivery)
    .where(and(eq(delivery.factoryId, factoryId), isNull(delivery.correctsId)));
  return `${code}-${yy}-${String(max + 1).padStart(6, "0")}`;
}

export async function recordDeliveryAction(input: z.input<typeof deliverySchema>): Promise<Result<{ receiptNo: string; sms: string }>> {
  const ctx = await coop(canRecordDelivery);
  if ("error" in ctx) return fail(ctx.error);
  const p = deliverySchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const [f] = await db.select({ farmer, factoryName: factory.name, factoryCode: factory.code }).from(farmer).innerJoin(factory, eq(factory.id, farmer.factoryId)).where(and(eq(farmer.id, p.data.farmerId), eq(farmer.orgId, ctx.org.id)));
  if (!f) return fail("That member isn't in your cooperative.");
  const [pl] = await db.select().from(plot).where(and(eq(plot.id, p.data.plotId), eq(plot.farmerId, f.farmer.id)));
  if (!pl) return fail("That plot doesn't belong to this member.");
  const now = new Date();
  const receiptNo = await nextReceiptNo(f.farmer.factoryId, f.factoryCode ?? factoryCodeFrom(f.factoryName), now);
  await db.insert(delivery).values({ orgId: ctx.org.id, factoryId: f.farmer.factoryId, farmerId: f.farmer.id, plotId: pl.id, receiptNo, kgCherry: p.data.kgCherry, quality: p.data.quality, deliveredAt: now, recordedBy: ctx.user.id });
  const [{ season }] = await db.select({ season: sql<number>`coalesce(sum(kg_cherry),0)::float` }).from(delivery).where(eq(delivery.farmerId, f.farmer.id));
  const sms = `${ctx.org.name.split(" ")[0]}: Umepeleka ${p.data.kgCherry}kg cherry leo, ${f.factoryName}. Msimu huu: ${Math.round(season)}kg. Risiti ${receiptNo}. Kosa? Jibu SHIDA.`;
  await db.insert(smsOutbox).values({ orgId: ctx.org.id, to: f.farmer.phone, body: sms, kind: "receipt" });
  revalidatePath("/coop", "layout");
  return { ok: true, receiptNo, sms };
}

/** Corrections never edit the original: they add a signed adjustment that references it. */
export async function correctDeliveryAction(input: { deliveryId: string; kgDelta: number; note: string }): Promise<Result> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const note = input.note?.trim();
  if (!note || note.length < 5) return fail("Say what was wrong, so the audit trail makes sense.");
  if (!Number.isFinite(input.kgDelta) || input.kgDelta === 0) return fail("Enter the change in kg, e.g. −2.5.");
  const [orig] = await db.select().from(delivery).where(and(eq(delivery.id, input.deliveryId), eq(delivery.orgId, ctx.org.id)));
  if (!orig) return fail("Delivery not found.");
  if (orig.kgCherry + input.kgDelta <= 0) return fail("A correction can't take the delivery to zero or below. Void it instead.");
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(delivery).where(eq(delivery.correctsId, orig.id));
  await db.insert(delivery).values({ ...orig, id: undefined, receiptNo: `${orig.receiptNo}-C${n + 1}`, kgCherry: input.kgDelta, correctsId: orig.id, note, deliveredAt: new Date(), recordedBy: ctx.user.id, createdAt: undefined });
  await db.insert(accessLog).values({ coopOrgId: ctx.org.id, actorName: `${ctx.user.name} (co-op)`, action: "Corrected delivery weight", subject: orig.receiptNo, farmerCount: 1, basis: "correction" });
  revalidatePath("/coop", "layout");
  return { ok: true };
}

/* ───────── Lots ───────── */

/** Pool every unpooled delivery at a factory into a new parchment lot. */
export async function poolLotAction(factoryId: string): Promise<Result<{ code: string; lotId: string }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const [f] = await db.select().from(factory).where(and(eq(factory.id, factoryId), eq(factory.orgId, ctx.org.id)));
  if (!f) return fail("Factory not found.");
  const rows = await db
    .select({ id: delivery.id, kg: delivery.kgCherry, at: delivery.deliveredAt })
    .from(delivery)
    .leftJoin(lotDelivery, eq(lotDelivery.deliveryId, delivery.id))
    .where(and(eq(delivery.factoryId, factoryId), isNull(lotDelivery.lotId)));
  if (!rows.length) return fail("There are no unpooled deliveries at this factory.");
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(substring(code from '\\d+$')::int), 100)` }).from(parchmentLot).where(eq(parchmentLot.orgId, ctx.org.id));
  const code = `P-26-${max + 1}`;
  const times = rows.map((r) => r.at.getTime());
  const iso = (t: number) => new Date(t + 3 * 3600_000).toISOString().slice(0, 10);
  const lotId = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(parchmentLot).values({ id: lotId, orgId: ctx.org.id, factoryId, code, status: "drying", pooledFrom: iso(Math.min(...times)), pooledTo: iso(Math.max(...times)) });
    await tx.insert(lotDelivery).values(rows.map((r) => ({ lotId, deliveryId: r.id, kgCherry: r.kg })));
  });
  revalidatePath("/coop", "layout");
  return { ok: true, code, lotId };
}

export async function weighParchmentAction(input: { lotId: string; parchmentKg: number; millName: string }): Promise<Result> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  if (!(input.parchmentKg > 0)) return fail("Enter the parchment weight in kg.");
  if (!input.millName?.trim()) return fail("Enter the dry mill it's going to.");
  const [lot] = await db.select().from(parchmentLot).where(and(eq(parchmentLot.id, input.lotId), eq(parchmentLot.orgId, ctx.org.id)));
  if (!lot) return fail("Lot not found.");
  if (lot.status !== "drying" && lot.status !== "collecting") return fail("This lot has already gone to the mill.");
  await db.update(parchmentLot).set({ parchmentKg: input.parchmentKg, status: "at_mill", millName: input.millName.trim(), sentToMillOn: new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10) }).where(eq(parchmentLot.id, lot.id));
  revalidatePath("/coop", "layout");
  return { ok: true };
}

const outturnSchema = z.object({
  lotId: z.string(),
  millName: z.string().trim().min(2, "Enter the mill"),
  statementNo: z.string().trim().min(2, "Enter the outturn statement number"),
  milledOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the milling date"),
  grades: z.array(z.object({ grade: z.string().trim().min(1), kg: z.coerce.number().min(0) })).min(1),
});

/** Enter the miller's outturn statement: one parchment lot becomes graded lots. */
export async function enterOutturnAction(input: z.input<typeof outturnSchema>): Promise<Result<{ clean: number }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = outturnSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const [lot] = await db.select().from(parchmentLot).where(and(eq(parchmentLot.id, p.data.lotId), eq(parchmentLot.orgId, ctx.org.id)));
  if (!lot) return fail("Lot not found.");
  if (lot.status !== "at_mill") return fail(lot.status === "drying" ? "Weigh the parchment and send it to the mill first." : "An outturn is already recorded for this lot.");
  const grades = p.data.grades.filter((g) => g.kg > 0);
  const clean = grades.reduce((s, g) => s + g.kg, 0);
  if (!grades.length) return fail("Enter at least one grade with kilograms.");
  if (clean > (lot.parchmentKg ?? 0)) return fail("Clean coffee can't weigh more than the parchment that went in.");
  const outturnId = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(outturn).values({ id: outturnId, orgId: ctx.org.id, parchmentLotId: lot.id, millName: p.data.millName, statementNo: p.data.statementNo, milledOn: p.data.milledOn, recordedBy: ctx.user.id });
    await tx.insert(gradedLot).values(grades.map((g) => ({ orgId: ctx.org.id, outturnId, parchmentLotId: lot.id, code: `${g.grade.toUpperCase()}-${lot.code.slice(2)}`, grade: g.grade.toUpperCase(), kgClean: g.kg })));
    await tx.update(parchmentLot).set({ status: "milled" }).where(eq(parchmentLot.id, lot.id));
  });
  revalidatePath("/coop", "layout");
  return { ok: true, clean };
}

const saleSchema = z.object({
  gradedLotId: z.string().min(1, "Choose the graded lot"),
  channel: z.enum(["nce", "direct"]),
  buyerOrgId: z.string().optional(),
  buyerName: z.string().trim().optional(),
  kgClean: z.coerce.number().positive("Enter the kilograms sold"),
  priceUsdPerKg: z.coerce.number().positive("Enter the price per kg").max(40, "Check the price: that's above any recorded NCE price."),
  soldOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the sale date"),
});

export async function recordSaleAction(input: z.input<typeof saleSchema>): Promise<Result<{ code: string }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = saleSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const [g] = await db.select().from(gradedLot).where(and(eq(gradedLot.id, p.data.gradedLotId), eq(gradedLot.orgId, ctx.org.id)));
  if (!g) return fail("Graded lot not found.");
  const existing = await db.select({ kg: sale.kgClean }).from(sale).where(eq(sale.gradedLotId, g.id));
  const check = checkSalesWithinGraded(g.kgClean, [...existing.map((e) => e.kg), p.data.kgClean]);
  if (!check.ok) return fail(`Only ${Math.max(0, g.kgClean - existing.reduce((s, e) => s + e.kg, 0)).toLocaleString("en-KE")} kg of ${g.code} is left to sell.`);
  let buyerName = p.data.buyerName ?? "";
  let buyerOrgId: string | null = null;
  if (p.data.buyerOrgId) {
    const [b] = await db.select().from(organization).where(and(eq(organization.id, p.data.buyerOrgId), eq(organization.kind, "exporter")));
    if (!b) return fail("That exporter isn't on Mizizi.");
    buyerOrgId = b.id;
    buyerName = b.name;
  }
  if (!buyerName) return fail("Choose the buyer or type their name.");
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(substring(code from '\\d+$')::int), 800)` }).from(sale).where(eq(sale.orgId, ctx.org.id));
  const code = `S-26-${String(max + 1).padStart(4, "0")}`;
  await db.insert(sale).values({ orgId: ctx.org.id, gradedLotId: g.id, code, channel: p.data.channel, buyerOrgId, buyerName, kgClean: p.data.kgClean, priceUsdPerKg: p.data.priceUsdPerKg, soldOn: p.data.soldOn });
  await db.update(parchmentLot).set({ status: "sold" }).where(eq(parchmentLot.id, g.parchmentLotId));
  revalidatePath("/coop", "layout");
  return { ok: true, code };
}

/* ───────── Payouts ───────── */

export async function approvePayoutAction(runId: string): Promise<Result<{ approvals: number; needed: number }>> {
  const ctx = await coop(canApprovePayout);
  if ("error" in ctx) return fail(ctx.error);
  const [run] = await db.select().from(payoutRun).where(and(eq(payoutRun.id, runId), eq(payoutRun.orgId, ctx.org.id)));
  if (!run) return fail("Payout run not found.");
  if (run.status !== "awaiting_approval") return fail("This run no longer needs approval.");
  const mine = await db.select().from(payoutApproval).where(and(eq(payoutApproval.runId, runId), eq(payoutApproval.userId, ctx.user.id)));
  if (mine.length) return fail("You've already approved this run. Another committee member needs to approve.");
  await db.insert(payoutApproval).values({ runId, userId: ctx.user.id });
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(payoutApproval).where(eq(payoutApproval.runId, runId));
  if (n >= run.approvalsNeeded) await db.update(payoutRun).set({ status: "approved" }).where(eq(payoutRun.id, runId));
  revalidatePath("/coop", "layout");
  return { ok: true, approvals: n, needed: run.approvalsNeeded };
}

/**
 * Sends the payout. M-Pesa B2C (Daraja) isn't connected yet, so this runs in sandbox mode:
 * each line gets a sandbox reference and every farmer gets an SMS statement in the outbox.
 */
export async function sendPayoutAction(runId: string): Promise<Result<{ sent: number; held: number }>> {
  const ctx = await coop(canApprovePayout);
  if ("error" in ctx) return fail(ctx.error);
  const [run] = await db.select({ run: payoutRun, lotCode: parchmentLot.code }).from(payoutRun).innerJoin(parchmentLot, eq(parchmentLot.id, payoutRun.parchmentLotId)).where(and(eq(payoutRun.id, runId), eq(payoutRun.orgId, ctx.org.id)));
  if (!run) return fail("Payout run not found.");
  if (run.run.status !== "approved") return fail(run.run.status === "paid" ? "This run has already been paid." : "The committee hasn't finished approving this run.");
  const lines = await db.select({ l: payoutLine, phone: farmer.phone }).from(payoutLine).innerJoin(farmer, eq(farmer.id, payoutLine.farmerId)).where(eq(payoutLine.runId, runId));
  const ok = lines.filter((x) => x.l.mpesaStatus !== "number_check");
  const ref = () => `SBX${crypto.randomUUID().replace(/-/g, "").slice(0, 7).toUpperCase()}`;
  const days = Math.round((Date.now() - new Date(`${run.run.lastSaleOn}T00:00:00+03:00`).getTime()) / 86_400_000);
  await db.transaction(async (tx) => {
    for (const x of ok) {
      const r = ref();
      await tx.update(payoutLine).set({ mpesaStatus: "sent", mpesaRef: r }).where(eq(payoutLine.id, x.l.id));
      await tx.insert(smsOutbox).values({ orgId: ctx.org.id, to: x.phone, kind: "payout", body: `${ctx.org.name.split(" ")[0]}: Umelipwa KES ${Math.round(x.l.netKes).toLocaleString("en-KE")} kwa M-Pesa ${r}. Lot ${run.lotCode}: ${x.l.kgCherry.toLocaleString("en-KE", { maximumFractionDigits: 1 })}kg, makato KES ${Math.round(x.l.deductionsKes + x.l.advanceKes).toLocaleString("en-KE")}, bonus KES ${Math.round(x.l.premiumKes).toLocaleString("en-KE")}. Siku ${days} tangu mauzo.` });
    }
    await tx.update(payoutRun).set({ status: "paid", paidAt: new Date() }).where(eq(payoutRun.id, runId));
  });
  revalidatePath("/coop", "layout");
  return { ok: true, sent: ok.length, held: lines.length - ok.length };
}

/* ───────── Plots & consent ───────── */

const plotSchema = z.object({
  plotId: z.string(),
  lat: z.coerce.number().min(-4.8, "Latitude is outside Kenya").max(5.1, "Latitude is outside Kenya"),
  lon: z.coerce.number().min(33.9, "Longitude is outside Kenya").max(41.95, "Longitude is outside Kenya"),
  checkStatus: z.enum(["clear", "recheck", "flagged", "unchecked"]),
  checkSource: z.string().trim().optional(),
});

/** Record the plot's location (a point; polygons come from the mapping import) and its deforestation check. */
export async function updatePlotAction(input: z.input<typeof plotSchema>): Promise<Result> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = plotSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const [pl] = await db.select().from(plot).where(and(eq(plot.id, p.data.plotId), eq(plot.orgId, ctx.org.id)));
  if (!pl) return fail("Plot not found.");
  if (pl.areaHa > 4 && pl.geometryType !== "polygon") {
    // Allowed, but readiness will still flag it: plots over 4 ha need a polygon for the EUDR.
  }
  const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  await db
    .update(plot)
    .set({
      lat: p.data.lat,
      lon: p.data.lon,
      geometryType: pl.geometryType === "polygon" ? "polygon" : "point",
      checkStatus: p.data.checkStatus,
      checkSource: p.data.checkStatus === "unchecked" ? null : p.data.checkSource || "EU Forest Observatory (2020 baseline)",
      checkedOn: p.data.checkStatus === "unchecked" ? null : today,
      mappedBy: pl.mappedBy ?? `${ctx.user.name} · GPS`,
    })
    .where(eq(plot.id, pl.id));
  await db.insert(accessLog).values({ coopOrgId: ctx.org.id, actorName: `${ctx.user.name} (co-op)`, action: "Updated plot location and check", subject: pl.code, farmerCount: 1, basis: "own_record" });
  revalidatePath("/coop", "layout");
  return { ok: true };
}

const analyzeSchema = z.object({
  plotId: z.string(),
  areaHa: z.coerce.number().positive("Enter the plot area before running the analysis").max(500),
  polygon: z.array(z.tuple([z.coerce.number(), z.coerce.number()])).min(3, "Add at least three corners"),
});

/** Save a plot polygon and run an advisory EO analysis. The reviewer still decides the EUDR check. */
export async function analyzePlotPolygonAction(input: z.input<typeof analyzeSchema>): Promise<Result<{ analysis: EoAnalysis }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = analyzeSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const [pl] = await db.select().from(plot).where(and(eq(plot.id, p.data.plotId), eq(plot.orgId, ctx.org.id)));
  if (!pl) return fail("Plot not found.");
  let polygon: [number, number][];
  try {
    polygon = normalizePolygon(p.data.polygon);
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Check the polygon corners.");
  }
  const analysis = await analyzePolygon({ plotCode: pl.code, areaHa: p.data.areaHa, polygon });
  const vertices = polygon.slice(0, -1);
  const lat = Math.round((vertices.reduce((s, v) => s + v[1], 0) / vertices.length) * 1e6) / 1e6;
  const lon = Math.round((vertices.reduce((s, v) => s + v[0], 0) / vertices.length) * 1e6) / 1e6;
  await db
    .update(plot)
    .set({
      lat,
      lon,
      polygon,
      geometryType: "polygon",
      checkSource: encodeAnalysis(analysis),
      checkedOn: analysis.observedAt,
      mappedBy: pl.mappedBy ?? `${ctx.user.name} · polygon`,
    })
    .where(eq(plot.id, pl.id));
  await db.insert(accessLog).values({ coopOrgId: ctx.org.id, actorName: `${ctx.user.name} (co-op)`, action: "Ran advisory EO analysis on plot polygon", subject: pl.code, farmerCount: 1, basis: "own_record" });
  revalidatePath("/coop", "layout");
  return { ok: true, analysis };
}

export async function setConsentAction(input: { farmerId: string; plotSharing: boolean }): Promise<Result> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const [f] = await db.select().from(farmer).where(and(eq(farmer.id, input.farmerId), eq(farmer.orgId, ctx.org.id)));
  if (!f) return fail("Member not found.");
  await db.update(farmer).set({ consentPlotSharing: input.plotSharing, consentAt: new Date() }).where(eq(farmer.id, f.id));
  await db.insert(accessLog).values({ coopOrgId: ctx.org.id, actorName: `${ctx.user.name} (co-op)`, action: input.plotSharing ? "Recorded consent to share plot data" : "Recorded withdrawal of consent", subject: f.memberNo, farmerCount: 1, basis: "own_record" });
  revalidatePath("/coop", "layout");
  return { ok: true };
}

/** Members and their plots for the delivery form's search. */
export async function searchMembersAction(q: string) {
  const ctx = await actionCtx("cooperative");
  if ("error" in ctx) return [];
  const term = `%${q.trim()}%`;
  const members = await db
    .select({ id: farmer.id, name: farmer.name, memberNo: farmer.memberNo, phone: farmer.phone, consent: farmer.consentPlotSharing, factory: factory.name })
    .from(farmer)
    .innerJoin(factory, eq(factory.id, farmer.factoryId))
    .where(and(eq(farmer.orgId, ctx.org.id), sql`(${farmer.name} ilike ${term} or ${farmer.memberNo} ilike ${term})`))
    .limit(8);
  const plots = members.length ? await db.select().from(plot).where(inArray(plot.farmerId, members.map((m) => m.id))) : [];
  return members.map((m) => ({ ...m, phone: `${m.phone.slice(0, 7)}···${m.phone.slice(-3)}`, plots: plots.filter((p) => p.farmerId === m.id).map((p) => ({ id: p.id, code: p.code, name: p.name, areaHa: p.areaHa, geometryType: p.geometryType, checkStatus: p.checkStatus })) }));
}

/* ───────── Setup: factories, members, plots ───────── */

const factorySchema = z.object({
  name: z.string().trim().min(3, "Enter the factory's name"),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2,3}$/, "Use 2 or 3 letters for the receipt code, e.g. KG"),
  cherryToParchment: z.coerce.number().min(4, "Most factories convert between 4.5 and 6 kg cherry to 1 kg parchment").max(7, "Most factories convert between 4.5 and 6 kg cherry to 1 kg parchment"),
  tolerancePct: z.coerce.number().min(0.1, "Tolerance must be at least 0.1%").max(5, "Keep the tolerance at 5% or less"),
});

/** A wet mill run by the cooperative. Its ratio and tolerance drive the mass balance check. */
export async function addFactoryAction(input: z.input<typeof factorySchema>): Promise<Result<{ id: string }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = factorySchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const clash = await db.select({ name: factory.name, code: factory.code }).from(factory).where(and(eq(factory.orgId, ctx.org.id), sql`(${factory.code} = ${p.data.code} or lower(${factory.name}) = lower(${p.data.name}))`));
  if (clash.length) return fail(clash[0].code === p.data.code ? `${clash[0].name} already uses the code ${p.data.code}.` : "A factory with that name is already registered.");
  const [row] = await db.insert(factory).values({ orgId: ctx.org.id, name: p.data.name, code: p.data.code, cherryToParchment: p.data.cherryToParchment, tolerance: p.data.tolerancePct / 100 }).returning({ id: factory.id });
  revalidatePath("/coop", "layout");
  return { ok: true, id: row.id };
}

/** Kenyan M-Pesa numbers to E.164: 0712 345 678, 254712345678 and +254712345678 all become +254712345678. */
function normalisePhone(raw: string) {
  const d = raw.replace(/[^\d+]/g, "");
  const m = d.match(/^(?:\+?254|0)?([17]\d{8})$/);
  return m ? `+254${m[1]}` : null;
}

const optionalCoord = (min: number, max: number, msg: string) =>
  z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(min, msg).max(max, msg).optional());

const plotFields = {
  plotName: z.string().trim().min(2, "Name the plot, e.g. Home shamba"),
  areaHa: z.coerce.number().positive("Enter the plot area in hectares").max(500, "Check the area: that's larger than any smallholding"),
  lat: optionalCoord(-4.8, 5.1, "Latitude is outside Kenya"),
  lon: optionalCoord(33.9, 41.95, "Longitude is outside Kenya"),
};

const memberSchema = z.object({
  factoryId: z.string().min(1, "Choose the factory this member delivers to"),
  memberNo: z.string().trim().toUpperCase().regex(/^[A-Z]{1,4}-\d{3,6}$/, "Member numbers look like GK-04127"),
  name: z.string().trim().min(3, "Enter the member's full name"),
  phone: z.string().trim().min(9, "Enter the member's M-Pesa number"),
  idLast4: z.string().trim().regex(/^\d{4}$/, "Enter the last 4 digits of the ID").optional().or(z.literal("")),
  consent: z.boolean(),
  ...plotFields,
});

const plotValues = (orgId: string, farmerId: string, code: string, d: { plotName: string; areaHa: number; lat?: number; lon?: number }, by: string) => {
  const located = d.lat != null && d.lon != null;
  return {
    orgId,
    farmerId,
    code,
    name: d.plotName,
    areaHa: d.areaHa,
    geometryType: located ? ("point" as const) : ("none" as const),
    lat: located ? d.lat : null,
    lon: located ? d.lon : null,
    checkStatus: "unchecked" as const,
    mappedBy: located ? `${by} · GPS` : null,
  };
};

/**
 * Register a member with their first coffee plot. The farmer never gets an account:
 * the cooperative holds the record, and consent is captured here on their behalf.
 */
export async function addMemberAction(input: z.input<typeof memberSchema>): Promise<Result<{ id: string }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = memberSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  if ((p.data.lat == null) !== (p.data.lon == null)) return fail("Enter both latitude and longitude, or leave both empty to map the plot later.");
  const phone = normalisePhone(p.data.phone);
  if (!phone) return fail("Enter a Safaricom number like 0712 345 678.");
  const [fac] = await db.select().from(factory).where(and(eq(factory.id, p.data.factoryId), eq(factory.orgId, ctx.org.id)));
  if (!fac) return fail("That factory isn't in your cooperative.");
  const [taken] = await db.select({ name: farmer.name }).from(farmer).where(and(eq(farmer.orgId, ctx.org.id), eq(farmer.memberNo, p.data.memberNo)));
  if (taken) return fail(`${p.data.memberNo} is already ${taken.name}'s member number.`);
  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(farmer).values({ id, orgId: ctx.org.id, factoryId: fac.id, memberNo: p.data.memberNo, name: p.data.name, phone, idLast4: p.data.idLast4 || null, consentPlotSharing: p.data.consent, consentAt: p.data.consent ? new Date() : null });
    await tx.insert(plot).values(plotValues(ctx.org.id, id, `${p.data.memberNo}-A`, p.data, ctx.user.name));
    await tx.insert(accessLog).values({ coopOrgId: ctx.org.id, actorName: `${ctx.user.name} (co-op)`, action: p.data.consent ? "Registered member with consent to share plot data" : "Registered member", subject: p.data.memberNo, farmerCount: 1, basis: "own_record" });
  });
  revalidatePath("/coop", "layout");
  return { ok: true, id };
}

const addPlotSchema = z.object({ farmerId: z.string().min(1), ...plotFields });

/** Another coffee plot for an existing member. Codes run GK-04127-A, -B, -C… */
export async function addPlotAction(input: z.input<typeof addPlotSchema>): Promise<Result<{ code: string }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = addPlotSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  if ((p.data.lat == null) !== (p.data.lon == null)) return fail("Enter both latitude and longitude, or leave both empty to map the plot later.");
  const [f] = await db.select().from(farmer).where(and(eq(farmer.id, p.data.farmerId), eq(farmer.orgId, ctx.org.id)));
  if (!f) return fail("Member not found.");
  const existing = await db.select({ code: plot.code }).from(plot).where(eq(plot.farmerId, f.id));
  const used = new Set(existing.map((x) => x.code));
  const letter = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => !used.has(`${f.memberNo}-${l}`));
  if (!letter) return fail("This member already has 26 plots.");
  const code = `${f.memberNo}-${letter}`;
  await db.insert(plot).values(plotValues(ctx.org.id, f.id, code, p.data, ctx.user.name));
  await db.insert(accessLog).values({ coopOrgId: ctx.org.id, actorName: `${ctx.user.name} (co-op)`, action: "Added a plot", subject: code, farmerCount: 1, basis: "own_record" });
  revalidatePath("/coop", "layout");
  return { ok: true, code };
}

/* ───────── Payout preparation ───────── */

const runSchema = z.object({
  lotId: z.string().min(1),
  usdToKes: z.coerce.number().min(50, "Check the exchange rate").max(300, "Check the exchange rate"),
  millingMarketingPct: z.coerce.number().min(0).max(30, "Milling and marketing above 30% needs a second look"),
  levyPct: z.coerce.number().min(0).max(10, "Check the levy"),
  premiumUsdPerKg: z.coerce.number().min(0).max(5, "Check the premium"),
  premiumFarmerSharePct: z.coerce.number().min(50, "At least half of any premium goes to farmers").max(100),
});

/**
 * Prepare the payout run for a fully sold parchment lot: every member is paid pro-rata by the cherry
 * they delivered into it. The run then waits for committee approvals before anything is sent.
 */
export async function preparePayoutAction(input: z.input<typeof runSchema>): Promise<Result<{ id: string; code: string; lines: number }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const p = runSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const [lot] = await db.select().from(parchmentLot).where(and(eq(parchmentLot.id, p.data.lotId), eq(parchmentLot.orgId, ctx.org.id)));
  if (!lot) return fail("Lot not found.");
  const [existing] = await db.select({ code: payoutRun.code }).from(payoutRun).where(eq(payoutRun.parchmentLotId, lot.id));
  if (existing) return fail(`This lot is already in payout run ${existing.code}.`);
  const graded = await db.select().from(gradedLot).where(eq(gradedLot.parchmentLotId, lot.id));
  if (!graded.length) return fail("Enter the outturn and record the sales first.");
  const sales = await db.select().from(sale).where(inArray(sale.gradedLotId, graded.map((g) => g.id)));
  const unsold = graded
    .map((g) => ({ code: g.code, left: g.kgClean - sales.filter((s) => s.gradedLotId === g.id).reduce((a, s) => a + s.kgClean, 0) }))
    .filter((g) => g.left > 0.01);
  if (unsold.length) return fail(`Sell every grade first so members are paid once for the whole lot. Still unsold: ${unsold.map((g) => `${g.code} (${Math.round(g.left).toLocaleString("en-KE")} kg)`).join(", ")}.`);
  const members = await db
    .select({ farmerId: delivery.farmerId, phone: farmer.phone, kgCherry: sql<number>`sum(${lotDelivery.kgCherry})::float` })
    .from(lotDelivery)
    .innerJoin(delivery, eq(delivery.id, lotDelivery.deliveryId))
    .innerJoin(farmer, eq(farmer.id, delivery.farmerId))
    .where(eq(lotDelivery.lotId, lot.id))
    .groupBy(delivery.farmerId, farmer.phone);
  const rules = { usdToKes: p.data.usdToKes, millingMarketingPct: p.data.millingMarketingPct / 100, levyPct: p.data.levyPct / 100, premiumUsdPerKg: p.data.premiumUsdPerKg, premiumFarmerShare: p.data.premiumFarmerSharePct / 100 };
  const valueUsd = sales.reduce((a, s) => a + s.kgClean * s.priceUsdPerKg, 0);
  const soldKg = sales.reduce((a, s) => a + s.kgClean, 0);
  const lines = payoutLines(valueUsd, soldKg, members.filter((m) => m.kgCherry > 0), rules);
  const phoneOk = new Map(members.map((m) => [m.farmerId, /^\+254[17]\d{8}$/.test(m.phone)]));
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(substring(code from '\\d+$')::int), 100)` }).from(payoutRun).where(eq(payoutRun.orgId, ctx.org.id));
  const code = `PR-${String(max + 1).padStart(4, "0")}`;
  const lastSaleOn = sales.map((s) => s.soldOn).sort().at(-1)!;
  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(payoutRun).values({ id, orgId: ctx.org.id, code, parchmentLotId: lot.id, status: "awaiting_approval", ...rules, lastSaleOn, approvalsNeeded: 3 });
    if (lines.length) await tx.insert(payoutLine).values(lines.map((l) => ({ ...l, runId: id, mpesaStatus: phoneOk.get(l.farmerId) ? ("queued" as const) : ("number_check" as const) })));
  });
  revalidatePath("/coop", "layout");
  return { ok: true, id, code, lines: lines.length };
}

/* ───────── Satellite deforestation check (Whisp) ───────── */

/**
 * Run the EUDR deforestation check on plots: one plot, or every mapped plot that isn't clear yet (up to 100).
 * The verdict, its indicators and the provider's version are stored as evidence; a person can still override it.
 */
export async function runSatelliteCheckAction(input: { plotIds?: string[]; all?: boolean } = {}): Promise<Result<{ checked: number; clear: number; recheck: number; flagged: number }>> {
  const ctx = await coop(canManageLots);
  if ("error" in ctx) return fail(ctx.error);
  const { checkPlots, whispConfigured } = await import("@/lib/forest/whisp");
  if (!whispConfigured()) return fail("The satellite check isn't connected yet. Add WHISP_API_KEY (free at whisp.openforis.org/register).");
  const where = input.plotIds?.length
    ? and(eq(plot.orgId, ctx.org.id), inArray(plot.id, input.plotIds.slice(0, 100)))
    : input.all
      ? and(eq(plot.orgId, ctx.org.id), sql`${plot.geometryType} <> 'none'`)
      : and(eq(plot.orgId, ctx.org.id), sql`${plot.geometryType} <> 'none'`, sql`${plot.checkStatus} <> 'clear'`);
  // 500 is Whisp's limit for one synchronous request.
  const rows = await db.select({ id: plot.id, code: plot.code, lat: plot.lat, lon: plot.lon, polygon: plot.polygon, geometryType: plot.geometryType }).from(plot).where(where).limit(500);
  const located = rows.filter((r) => r.geometryType !== "none");
  if (!located.length) return fail(rows.length ? "Map the plot first: a check needs its location." : "Every mapped plot is already clear.");
  let results;
  try {
    results = await checkPlots(located);
  } catch (e) {
    return fail((e as Error).message);
  }
  const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
  await db.transaction(async (tx) => {
    for (const r of results) {
      const after = r.evidence.disturbanceAfter2020 === null ? "" : r.evidence.disturbanceAfter2020 ? ", disturbance after 2020" : ", no disturbance after 2020";
      await tx
        .update(plot)
        .set({ checkStatus: r.status, checkSource: `Whisp satellite check (FAO / Forest Data Partnership; EU JRC forest map 2020): risk ${r.evidence.risk}${after}`, checkedOn: today, checkEvidence: r.evidence })
        .where(and(eq(plot.id, r.plotId), eq(plot.orgId, ctx.org.id)));
    }
    await tx.insert(accessLog).values({ coopOrgId: ctx.org.id, actorName: `${ctx.user.name} (co-op)`, action: "Ran satellite deforestation check (Whisp)", subject: results.length === 1 ? (located.find((p) => p.id === results[0]!.plotId)?.code ?? "1 plot") : `${results.length} plots`, farmerCount: results.length, basis: "own_record" });
  });
  revalidatePath("/coop", "layout");
  const count = (s: string) => results.filter((r) => r.status === s).length;
  return { ok: true, checked: results.length, clear: count("clear"), recheck: count("recheck"), flagged: count("flagged") };
}
