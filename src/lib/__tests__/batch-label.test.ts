import { describe, expect, it } from "vitest";
import { batchQrPng, renderBatchLabelPdf } from "@/lib/packs/batch-label";
import { PACK_FILES } from "@/lib/packs/generate";
import type { PackData } from "@/lib/packs/types";

const pack = {
  code: "DDP-0391",
  version: 2,
  verifyCode: "41D0-AA7C-2F91",
  verifyUrl: "https://mizizitrace.co.ke/verify/41D0-AA7C-2F91",
  certificateNo: "MZ-CERT-0391-2",
  exporter: { name: "Kahawa Export Ltd" },
  signedByName: "Daniel Omondi",
  generatedAt: new Date("2026-11-28T08:15:00Z"),
  totals: { kg: 1000 },
  lots: [{ gradedCode: "AA-26-117", kgClean: 400, coop: { county: "Nyeri" } }],
} as unknown as PackData;

describe("batch verification label", () => {
  it("is included as a downloadable pack file", () => {
    expect(PACK_FILES.map((f) => f.name)).toContain("batch_labels.pdf");
    expect(PACK_FILES.map((f) => f.name)).toContain("batch_qr.png");
  });

  it("renders a scannable PNG and a printable PDF label", async () => {
    const png = await batchQrPng(pack);
    expect(png.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const pdf = await renderBatchLabelPdf(pack, png);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1")).toMatch(/MediaBox\s*\[\s*0 0 113\.\d+ 141\.\d+\s*\]/);
  });
});
