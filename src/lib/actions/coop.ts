"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { accessLog, delivery, factory, farmer, gradedLot, lotDelivery, organization, outturn, parchmentLot, payoutApproval, payoutLine, payoutRun, plot, sale, smsOutbox } from "@/db/schema";
import { checkSalesWithinGraded } from "@/lib/lineage";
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

export async function recordDeliveryAction(input: z.input<typeof deliverySchema>): Promise<Result<{ receiptNo: string; sms: string }>> {
  const ctx = await coop(canRecordDelivery);
  if ("error" in ctx) return fail(ctx.error);
  const p = deliverySchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const [f] = await db.select({ farmer, factoryName: factory.name }).from(farmer).innerJoin(factory, eq(factory.id, farmer.factoryId)).where(and(eq(farmer.id, p.data.farmerId), eq(farmer.orgId, ctx.org.id)));
  if (!f) return fail("That member isn't in your cooperative.");
  const [pl] = await db.select().from(plot).where(and(eq(plot.id, p.data.plotId), eq(plot.farmerId, f.farmer.id)));
  if (!pl) return fail("That plot doesn't belong to this member.");
  const prefix = f.factoryName.slice(0, 2).toUpperCase();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(delivery).where(eq(delivery.factoryId, f.farmer.factoryId));
  const receiptNo = `${prefix}-26-${String(n + 1).padStart(6, "0")}-W`;
  const now = new Date();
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
      await tx.insert(smsOutbox).values({ orgId: ctx.org.id, to: x.phone, kind: "payout", body: `${ctx.org.name.split(" ")[0]}: Umelipwa KES ${Math.round(x.l.netKes).toLocaleString("en-KE")} kwa M-Pesa ${r}. Lot ${run.lotCode}: ${x.l.kgCherry}kg, makato KES ${Math.round(x.l.deductionsKes + x.l.advanceKes).toLocaleString("en-KE")}, bonus KES ${Math.round(x.l.premiumKes).toLocaleString("en-KE")}. Siku ${days} tangu mauzo.` });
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
