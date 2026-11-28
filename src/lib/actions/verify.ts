"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { evidencePack, organization, packFile } from "@/db/schema";

export type HashCheck = { match: false } | { match: true; file: string; pack: string; version: number; status: "draft" | "generated" | "superseded"; issuer: string; verifyCode: string | null };

/** Public: does this SHA-256 match any file Mizizi issued? The file itself never leaves the browser. */
export async function checkHashAction(sha256: string): Promise<HashCheck> {
  if (!/^[a-f0-9]{64}$/.test(sha256)) return { match: false };
  const [row] = await db
    .select({ file: packFile.name, pack: evidencePack.code, version: evidencePack.version, status: evidencePack.status, issuer: organization.name, verifyCode: evidencePack.verifyCode })
    .from(packFile)
    .innerJoin(evidencePack, eq(evidencePack.id, packFile.packId))
    .innerJoin(organization, eq(organization.id, evidencePack.orgId))
    .where(eq(packFile.sha256, sha256));
  return row ? { match: true, ...row } : { match: false };
}
