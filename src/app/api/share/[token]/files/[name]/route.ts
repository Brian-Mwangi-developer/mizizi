import { packByShareToken } from "@/lib/data/exporter";
import { fileResponse, logDownload } from "@/lib/packs/serve";

/** EU operator downloads through the share link. Each download is logged. */
export async function GET(_req: Request, ctx: RouteContext<"/api/share/[token]/files/[name]">) {
  const { token, name } = await ctx.params;
  const p = await packByShareToken(token);
  if (!p || p.status !== "generated") return new Response("This link is no longer valid.", { status: 404 });
  await logDownload(p.id, name, p.operatorName);
  return fileResponse(p.id, name);
}
