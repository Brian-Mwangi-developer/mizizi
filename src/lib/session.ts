import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import { member, organization } from "@/db/schema";
import { auth } from "@/lib/auth";
import type { RoleName } from "@/lib/roles";

export type OrgKind = "cooperative" | "exporter";

export type Ctx = {
  user: { id: string; name: string; email: string };
  org: { id: string; name: string; kind: OrgKind; status: string; county: string | null; licenceNo: string | null; licenceType: string | null; registrationNo: string | null };
  role: RoleName;
};

/** The signed-in user and the organisation they're working in. Null when signed out. */
export const getContext = cache(async (): Promise<Ctx | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const memberships = await db
    .select({ org: organization, role: member.role })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, session.user.id))
    .orderBy(asc(member.createdAt));
  if (!memberships.length) return null;
  const active = memberships.find((m) => m.org.id === session.session.activeOrganizationId) ?? memberships[0];
  const o = active.org;
  return {
    user: { id: session.user.id, name: session.user.name, email: session.user.email },
    org: { id: o.id, name: o.name, kind: o.kind as OrgKind, status: o.status ?? "pending", county: o.county, licenceNo: o.licenceNo, licenceType: o.licenceType, registrationNo: o.registrationNo },
    role: active.role as RoleName,
  };
});

/** For pages: signed in, approved, and the right kind of organisation. Redirects otherwise. */
export async function requireOrg(kind?: OrgKind): Promise<Ctx> {
  const ctx = await getContext();
  if (!ctx) redirect("/sign-in?expired=1");
  if (ctx.org.status !== "approved") redirect("/pending");
  if (kind && ctx.org.kind !== kind) redirect(homeFor(ctx.org.kind));
  return ctx;
}

export const homeFor = (kind: OrgKind) => (kind === "cooperative" ? "/coop" : "/exporter");

/** For server actions: same checks, but returns an error message instead of redirecting. */
export async function actionCtx(kind: OrgKind): Promise<Ctx | { error: string }> {
  const ctx = await getContext();
  if (!ctx) return { error: "Your session has ended. Sign in again." };
  if (ctx.org.status !== "approved") return { error: "Your organisation is still under review." };
  if (ctx.org.kind !== kind) return { error: "That isn't available for your organisation." };
  return ctx;
}

export const isMember = (orgId: string, userId: string) => db.select().from(member).where(and(eq(member.organizationId, orgId), eq(member.userId, userId)));
