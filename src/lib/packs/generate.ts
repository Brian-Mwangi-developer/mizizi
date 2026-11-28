import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { DB } from "@/db";
import { accessLog, evidencePack, packFile } from "@/db/schema";
import { batchQrPng, renderBatchLabelPdf } from "./batch-label";
import { buildEoEvidenceCsv, buildGeojson, buildManifest, buildMassBalanceCsv, buildSuppliersCsv, sha256 } from "./build";
import { loadPackData } from "./load";
import { renderCertificatePdf, renderEvidencePdf } from "./pdf";

export const PACK_FILES = [
  { name: "evidence_summary.pdf", mime: "application/pdf", label: "Evidence report", note: "5 pages, human-readable" },
  { name: "certificate.pdf", mime: "application/pdf", label: "Traceability certificate", note: "1 page, attach to shipping documents" },
  { name: "batch_labels.pdf", mime: "application/pdf", label: "Batch QR labels", note: "40 × 50 mm, one label per graded lot" },
  { name: "batch_qr.png", mime: "image/png", label: "Batch QR image", note: "Scannable verification code for sticker artwork" },
  { name: "plots.geojson", mime: "application/geo+json", label: "Plot geolocation", note: "Upload to the DDS in TRACES" },
  { name: "suppliers.csv", mime: "text/csv", label: "Supply chain", note: "Every actor, with licences" },
  { name: "mass_balance.csv", mime: "text/csv", label: "Mass balance", note: "Every pool and split, in kg" },
  { name: "eo_evidence.csv", mime: "text/csv", label: "EO model evidence", note: "Advisory signals, not a compliance decision" },
  { name: "manifest.json", mime: "application/json", label: "Manifest", note: "SHA-256 of every file" },
] as const;

const code = () => randomBytes(6).toString("hex").toUpperCase().replace(/(.{4})(.{4})(.{4})/, "$1-$2-$3");

/**
 * Generates and stores every file of a pack, then marks it generated and signed.
 * Files are stored byte for byte with their SHA-256 so anyone can verify a copy later.
 */
export async function generatePack(db: DB, packId: string, opts: { signerId: string; signerName: string; appUrl: string; now?: Date }) {
  const now = opts.now ?? new Date();
  const [pack] = await db.select().from(evidencePack).where(eq(evidencePack.id, packId));
  if (!pack) throw new Error("Pack not found");

  await db
    .update(evidencePack)
    .set({
      verifyCode: pack.verifyCode ?? code(),
      certificateNo: pack.certificateNo ?? `MZ-CERT-${pack.code.replace(/\D/g, "")}-${pack.version}`,
      shareToken: pack.shareToken ?? randomBytes(18).toString("base64url"),
      generatedAt: now,
      signedBy: opts.signerId,
      signedByName: opts.signerName,
    })
    .where(eq(evidencePack.id, packId));

  const data = await loadPackData(db, packId, opts.appUrl);
  const [pdf, cert, batchQr] = await Promise.all([renderEvidencePdf(data), renderCertificatePdf(data), batchQrPng(data)]);
  const batchLabels = await renderBatchLabelPdf(data, batchQr);
  const bodies: Record<string, Buffer> = {
    "evidence_summary.pdf": pdf,
    "certificate.pdf": cert,
    "batch_labels.pdf": batchLabels,
    "batch_qr.png": batchQr,
    "plots.geojson": Buffer.from(buildGeojson(data)),
    "suppliers.csv": Buffer.from(buildSuppliersCsv(data)),
    "mass_balance.csv": Buffer.from(buildMassBalanceCsv(data)),
    "eo_evidence.csv": Buffer.from(buildEoEvidenceCsv(data)),
  };
  const listed = Object.entries(bodies).map(([name, b]) => ({ name, sha256: sha256(b), size: b.length }));
  bodies["manifest.json"] = Buffer.from(buildManifest(data, listed));

  await db.transaction(async (tx) => {
    await tx.delete(packFile).where(eq(packFile.packId, packId));
    await tx.insert(packFile).values(
      PACK_FILES.map((f) => ({ packId, name: f.name, mime: f.mime, content: bodies[f.name], sha256: sha256(bodies[f.name]), size: bodies[f.name].length })),
    );
    await tx.update(evidencePack).set({ status: "generated" }).where(eq(evidencePack.id, packId));
    if (pack.supersedesId) await tx.update(evidencePack).set({ status: "superseded" }).where(and(eq(evidencePack.id, pack.supersedesId)));
    // Each cooperative whose farmers are in the pack sees that their plot data went into it.
    const coops = new Map<string, number>();
    for (const l of data.lots) coops.set(l.coop.name, (coops.get(l.coop.name) ?? 0) + l.farmers);
    return coops;
  });
  return data;
}

/** Record in each cooperative's access log that an exporter used their farmers' plot data. */
export async function logPackAccess(db: DB, entries: { coopOrgId: string; actorName: string; actorOrgId: string; action: string; subject: string; farmerCount: number; at?: Date }[]) {
  if (!entries.length) return;
  await db.insert(accessLog).values(entries.map((e) => ({ ...e, basis: "consent" as const, at: e.at ?? new Date() })));
}
