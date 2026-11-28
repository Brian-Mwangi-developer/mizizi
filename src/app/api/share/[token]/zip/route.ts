import { packByShareToken } from "@/lib/data/exporter";
import { logDownload, zipResponse } from "@/lib/packs/serve";

export async function GET(_req: Request, ctx: RouteContext<"/api/share/[token]/zip">) {
  const { token } = await ctx.params;
  const p = await packByShareToken(token);
  if (!p || p.status !== "generated") return new Response("This link is no longer valid.", { status: 404 });
  await logDownload(p.id, "all files (zip)", p.operatorName);
  return zipResponse(p.id);
}
