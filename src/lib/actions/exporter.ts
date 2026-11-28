"use server";

import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { evidencePack, gradedLot, packItem, sale, signCode, smsOutbox } from "@/db/schema";
import { generatePack, logPackAccess } from "@/lib/packs/generate";
import { traceSales } from "@/lib/data/exporter";
import { canSignPack } from "@/lib/roles";
import { actionCtx } from "@/lib/session";

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const fail = (error: string) => ({ ok: false as const, error });
const appUrl = () => process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

async function exporter(check?: (r: string) => boolean) {
  const ctx = await actionCtx("exporter");
  if ("error" in ctx) return ctx;
  if (check && !check(ctx.role)) return { error: "Only your compliance lead or admin can sign evidence packs." };
  return ctx;
}

const packSchema = z.object({
  shipmentRef: z.string().trim().min(3, "Enter the shipment reference"),
  container: z.string().trim().max(20).optional(),
  route: z.string().trim().max(80).optional(),
  operatorName: z.string().trim().min(2, "Enter the EU operator's legal name"),
  operatorCountry: z.string().trim().length(2, "Use the 2-letter country code, e.g. NL"),
  operatorEmail: z.email("Enter the operator's email").optional().or(z.literal("")),
  items: z.array(z.object({ saleId: z.string(), kgClean: z.coerce.number().positive() })).min(1, "Add at least one lot"),
});

export async function createPackAction(input: z.input<typeof packSchema>): Promise<Result<{ id: string; code: string }>> {
  const ctx = await exporter();
  if ("error" in ctx) return fail(ctx.error);
  const p = packSchema.safeParse(input);
  if (!p.success) return fail(p.error.issues[0].message);
  const sales = await db.select().from(sale).where(and(inArray(sale.id, p.data.items.map((i) => i.saleId)), eq(sale.buyerOrgId, ctx.org.id)));
  if (sales.length !== p.data.items.length) return fail("Some of those lots weren't bought by your company.");
  for (const i of p.data.items) {
    const s = sales.find((x) => x.id === i.saleId)!;
    if (i.kgClean > s.kgClean + 0.001) return fail(`${s.code}: you bought ${s.kgClean.toLocaleString("en-KE")} kg, so the pack can't include more.`);
  }
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(substring(code from '\\d+$')::int), 390)` }).from(evidencePack).where(eq(evidencePack.orgId, ctx.org.id));
  const code = `DDP-${String(max + 1).padStart(4, "0")}`;
  const id = crypto.randomUUID();
  await db.insert(evidencePack).values({ id, orgId: ctx.org.id, code, version: 1, status: "draft", shipmentRef: p.data.shipmentRef, container: p.data.container || null, route: p.data.route || null, operatorName: p.data.operatorName, operatorCountry: p.data.operatorCountry.toUpperCase(), operatorEmail: p.data.operatorEmail || null });
  await db.insert(packItem).values(p.data.items.map((i) => ({ packId: id, saleId: i.saleId, kgClean: i.kgClean })));
  revalidatePath("/exporter", "layout");
  return { ok: true, id, code };
}

/** Sends a 6-digit signing code. SMS isn't connected yet, so it lands in the outbox and the toast says so. */
export async function sendSignCodeAction(packId: string): Promise<Result<{ devCode?: string }>> {
  const ctx = await exporter(canSignPack);
  if ("error" in ctx) return fail(ctx.error);
  const [pack] = await db.select().from(evidencePack).where(and(eq(evidencePack.id, packId), eq(evidencePack.orgId, ctx.org.id)));
  if (!pack) return fail("Pack not found.");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.insert(signCode).values({ userId: ctx.user.id, packId, codeHash: hash(`${packId}:${code}`), expiresAt: new Date(Date.now() + 10 * 60_000) });
  await db.insert(smsOutbox).values({ orgId: ctx.org.id, to: ctx.user.email, kind: "sign_code", body: `Mizizi Trace: your code to sign ${pack.code} v${pack.version} is ${code}. It expires in 10 minutes.` });
  return { ok: true, devCode: process.env.NODE_ENV === "production" ? undefined : code };
}

export async function signAndGenerateAction(input: { packId: string; code: string; confirm: boolean }): Promise<Result<{ verifyCode: string }>> {
  const ctx = await exporter(canSignPack);
  if ("error" in ctx) return fail(ctx.error);
  if (!input.confirm) return fail("Confirm the declaration before signing.");
  const [pack] = await db.select().from(evidencePack).where(and(eq(evidencePack.id, input.packId), eq(evidencePack.orgId, ctx.org.id)));
  if (!pack) return fail("Pack not found.");
  if (pack.status !== "draft") return fail("This version is already generated. Create a new version to change it.");
  const [code] = await db
    .select()
    .from(signCode)
    .where(and(eq(signCode.packId, pack.id), eq(signCode.userId, ctx.user.id), eq(signCode.codeHash, hash(`${pack.id}:${input.code.trim()}`)), isNull(signCode.usedAt), gt(signCode.expiresAt, new Date())))
    .orderBy(desc(signCode.expiresAt));
  if (!code) return fail("That code is wrong or has expired. Send a new one.");
  const items = await db.select().from(packItem).where(eq(packItem.packId, pack.id));
  const t = await traceSales(items.map((i) => i.saleId));
  if (!t.readiness.ready) return fail(`Can't generate yet: ${t.readiness.blockers.join("; ")}.`);
  const failing = t.lineages.find((l) => !l.checks.cherryParchment.ok || !l.checks.sales.ok);
  if (failing) return fail(`Mass balance doesn't reconcile for ${failing.graded.code}: ${failing.checks.cherryParchment.ok ? failing.checks.sales.label : failing.checks.cherryParchment.label}. The cooperative needs to resolve it.`);
  await db.update(signCode).set({ usedAt: new Date() }).where(eq(signCode.id, code.id));
  const data = await generatePack(db, pack.id, { signerId: ctx.user.id, signerName: ctx.user.name, appUrl: appUrl() });
  const byCoop = new Map<string, { coopOrgId: string; farmers: number; lots: string[] }>();
  for (const l of t.lineages) {
    const e = byCoop.get(l.coop.id) ?? { coopOrgId: l.coop.id, farmers: 0, lots: [] };
    e.farmers += l.farmers;
    e.lots.push(l.graded.code);
    byCoop.set(l.coop.id, e);
  }
  await logPackAccess(db, [...byCoop.values()].map((c) => ({ coopOrgId: c.coopOrgId, actorName: ctx.org.name, actorOrgId: ctx.org.id, action: `Generated EUDR pack ${pack.code} v${pack.version}`, subject: c.lots.join(", "), farmerCount: c.farmers })));
  revalidatePath("/exporter", "layout");
  return { ok: true, verifyCode: data.verifyCode };
}

/** Start a corrected version. The old one stays verifiable and is marked superseded once the new one is generated. */
export async function newVersionAction(packId: string): Promise<Result<{ id: string }>> {
  const ctx = await exporter(canSignPack);
  if ("error" in ctx) return fail(ctx.error);
  const [pack] = await db.select().from(evidencePack).where(and(eq(evidencePack.id, packId), eq(evidencePack.orgId, ctx.org.id)));
  if (!pack) return fail("Pack not found.");
  if (pack.status !== "generated") return fail("Only a generated pack can be revised.");
  const draft = await db.select().from(evidencePack).where(and(eq(evidencePack.code, pack.code), eq(evidencePack.status, "draft"), eq(evidencePack.orgId, ctx.org.id)));
  if (draft.length) return { ok: true, id: draft[0].id };
  const id = crypto.randomUUID();
  const items = await db.select().from(packItem).where(eq(packItem.packId, pack.id));
  await db.insert(evidencePack).values({ id, orgId: ctx.org.id, code: pack.code, version: pack.version + 1, supersedesId: pack.id, status: "draft", shipmentRef: pack.shipmentRef, container: pack.container, route: pack.route, operatorName: pack.operatorName, operatorCountry: pack.operatorCountry, operatorEmail: pack.operatorEmail });
  await db.insert(packItem).values(items.map((i) => ({ ...i, packId: id })));
  revalidatePath("/exporter", "layout");
  return { ok: true, id };
}

/** Called from the importer's share page: they paste the DDS reference number once filed in TRACES. */
export async function reportDdsAction(input: { token: string; ddsRef: string }): Promise<Result> {
  const ref = input.ddsRef.trim();
  if (ref.length < 6 || ref.length > 40) return fail("Paste the DDS reference number from TRACES.");
  const [pack] = await db.select().from(evidencePack).where(eq(evidencePack.shareToken, input.token));
  if (!pack || pack.status !== "generated") return fail("This link is no longer valid.");
  await db.update(evidencePack).set({ ddsRef: ref }).where(eq(evidencePack.id, pack.id));
  return { ok: true };
}

/** Sales this exporter bought, for the pack builder. */
export async function buyableSalesAction() {
  const ctx = await exporter();
  if ("error" in ctx) return [];
  return db.select({ id: sale.id, code: sale.code, kg: sale.kgClean, gradedCode: gradedLot.code }).from(sale).innerJoin(gradedLot, eq(gradedLot.id, sale.gradedLotId)).where(eq(sale.buyerOrgId, ctx.org.id));
}
