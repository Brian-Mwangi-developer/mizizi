import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { evidencePack } from "@/db/schema";
import { fileResponse } from "@/lib/packs/serve";
import { getContext } from "@/lib/session";

export async function GET(_req: Request, ctx: RouteContext<"/api/packs/[id]/files/[name]">) {
  const { id, name } = await ctx.params;
  const me = await getContext();
  if (!me || me.org.kind !== "exporter") return new Response("Sign in", { status: 401 });
  const [p] = await db.select({ id: evidencePack.id }).from(evidencePack).where(and(eq(evidencePack.id, id), eq(evidencePack.orgId, me.org.id)));
  if (!p) return new Response("Not found", { status: 404 });
  return fileResponse(id, name);
}
