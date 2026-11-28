"use server";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { z } from "zod";
import { db } from "@/db";
import { member, organization } from "@/db/schema";
import { auth } from "@/lib/auth";
import { getContext } from "@/lib/session";

const schema = z.object({
  kind: z.enum(["cooperative", "exporter"]),
  orgName: z.string().trim().min(3, "Use the registered name").max(100),
  registrationNo: z.string().trim().min(2, "Enter the registration number").max(40),
  county: z.string().trim().min(2, "Choose a county"),
  licenceType: z.string().trim().min(2, "Choose the licence type"),
  licenceNo: z.string().trim().min(2, "Enter the licence number").max(60),
  name: z.string().trim().min(2, "Enter your full name").max(80),
  email: z.email("Enter a valid work email").transform((s) => s.toLowerCase()),
  password: z.string().min(10, "Use at least 10 characters").max(128),
});

export type ApplyResult = { ok: true } | { ok: false; error: string; field?: string };

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

/** Creates the admin account (Better Auth) and the organisation, pending licence review. */
export async function applyAction(input: z.input<typeof schema>): Promise<ApplyResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.message, field: String(issue.path[0] ?? "") };
  }
  const d = parsed.data;
  let userId: string;
  try {
    const res = await auth.api.signUpEmail({ body: { name: d.name, email: d.email, password: d.password }, headers: await headers() });
    userId = res.user.id;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (/exist/i.test(msg)) return { ok: false, error: "An account with that email already exists. Sign in instead.", field: "email" };
    return { ok: false, error: "We couldn't create the account. Check the details and try again." };
  }
  let slug = slugify(d.orgName) || "org";
  const taken = await db.select({ id: organization.id }).from(organization).where(eq(organization.slug, slug));
  if (taken.length) slug = `${slug}-${crypto.randomUUID().slice(0, 6)}`;
  const orgId = crypto.randomUUID();
  await db.insert(organization).values({ id: orgId, name: d.orgName, slug, kind: d.kind, status: "pending", registrationNo: d.registrationNo, county: d.county, licenceType: d.licenceType, licenceNo: d.licenceNo, createdAt: new Date() });
  await db.insert(member).values({ id: crypto.randomUUID(), organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  return { ok: true };
}

/**
 * Local demo only. In production, approval happens in the Mizizi admin's review queue after the licence check.
 * Disabled when NODE_ENV is production.
 */
export async function approveForDemoAction(): Promise<ApplyResult> {
  if (process.env.NODE_ENV === "production") return { ok: false, error: "Approval happens in the admin review queue." };
  const ctx = await getContext();
  if (!ctx) return { ok: false, error: "Sign in first." };
  await db.update(organization).set({ status: "approved" }).where(eq(organization.id, ctx.org.id));
  return { ok: true };
}
