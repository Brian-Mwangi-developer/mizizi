import "server-only";
import JSZip from "jszip";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { evidencePack, packDownload, packFile } from "@/db/schema";

export async function fileResponse(packId: string, name: string) {
  const [f] = await db.select().from(packFile).where(and(eq(packFile.packId, packId), eq(packFile.name, name)));
  if (!f) return new Response("Not found", { status: 404 });
  const [p] = await db.select({ code: evidencePack.code, version: evidencePack.version }).from(evidencePack).where(eq(evidencePack.id, packId));
  return new Response(new Uint8Array(f.content), {
    headers: { "content-type": f.mime, "content-disposition": `attachment; filename="${p.code}-v${p.version}-${f.name}"`, "x-content-sha256": f.sha256, "cache-control": "private, no-store" },
  });
}

export async function zipResponse(packId: string) {
  const files = await db.select().from(packFile).where(eq(packFile.packId, packId));
  if (!files.length) return new Response("Not found", { status: 404 });
  const [p] = await db.select({ code: evidencePack.code, version: evidencePack.version }).from(evidencePack).where(eq(evidencePack.id, packId));
  const zip = new JSZip();
  for (const f of files) zip.file(f.name, f.content);
  const body = await zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
  return new Response(body, { headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${p.code}-v${p.version}.zip"`, "cache-control": "private, no-store" } });
}

export const logDownload = (packId: string, file: string, by: string) => db.insert(packDownload).values({ packId, file, by });
