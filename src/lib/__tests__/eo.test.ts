import { describe, expect, it } from "vitest";
import { decodeAnalysis, demoAnalysis, encodeAnalysis, normalizePolygon } from "@/lib/eo/analysis";
import { EO_EVIDENCE, eoEvidenceForPlot, eoEvidenceForPlots, eoEvidenceFromAnalysis } from "@/lib/eo/evidence";
import { buildEoEvidenceCsv, buildGeojson } from "@/lib/packs/build";
import type { PackData } from "@/lib/packs/types";

const pack = { eoEvidence: [eoEvidenceForPlot("NYE-KAG-001")!] } as unknown as PackData;

describe("EO evidence registry", () => {
  it("has pilot rows without personal data", () => {
    expect(EO_EVIDENCE.length).toBeGreaterThan(0);
    expect(JSON.stringify(EO_EVIDENCE)).not.toMatch(/phone|member_no|farmer_name/i);
  });

  it("finds evidence by plot code and ignores unknown codes", () => {
    expect(eoEvidenceForPlot("NYE-KAG-001")?.coffeePresence2024).toBe(true);
    expect(eoEvidenceForPlots(["NYE-KAG-001", "missing", "NYE-OTH-003"])).toHaveLength(2);
  });

  it("writes advisory rows to CSV", () => {
    const csv = buildEoEvidenceCsv(pack);
    expect(csv).toContain("plot_code,source_dataset");
    expect(csv).toContain("NYE-KAG-001");
    expect(csv).toContain("advisory_only_not_eudr_decision");
  });
});

describe("polygon analysis", () => {
  const corners: [number, number][] = [
    [36.9874, -0.4211],
    [36.9894, -0.4211],
    [36.9894, -0.4191],
    [36.9874, -0.4191],
  ];

  it("closes rings and rejects invalid coordinates", () => {
    const ring = normalizePolygon(corners);
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]);
    expect(() => normalizePolygon([[42, -0.4], [42.01, -0.4], [42.01, -0.39]])).toThrow(/outside Kenya/);
  });

  it("returns deterministic advisory sample signals", () => {
    const input = { plotCode: "DEMO-001", areaHa: 5.2, polygon: corners };
    const a = demoAnalysis(input, normalizePolygon(corners));
    const b = demoAnalysis(input, normalizePolygon(corners));
    expect(a.mode).toBe("demo-sample");
    expect(a.note).toMatch(/must not be used for compliance/);
    expect(a.geometrySha256).toBe(b.geometrySha256);
    expect(a.coffeeProb2024).toBe(b.coffeeProb2024);
  });

  it("keeps generated evidence readable in packs without leaking encoded provenance", () => {
    const input = { plotCode: "DEMO-001", areaHa: 5.2, polygon: corners };
    const analysis = demoAnalysis(input, normalizePolygon(corners));
    const encoded = encodeAnalysis(analysis);
    expect(decodeAnalysis(encoded)?.analysis.plotCode).toBe("DEMO-001");
    const dynamicPack = {
      plots: [{ code: input.plotCode, geometryType: "polygon", areaHa: input.areaHa, lat: -0.42, lon: 36.98, polygon: [...corners, corners[0]], checkStatus: "unchecked", checkSource: encoded, checkedOn: analysis.observedAt, productionFrom: analysis.observedAt, productionTo: analysis.observedAt, lots: ["LOT-001"], kgClean: 10, consent: true }],
      eoEvidence: [eoEvidenceFromAnalysis(analysis)],
    } as unknown as PackData;
    expect(buildGeojson(dynamicPack)).not.toContain("EO:");
    expect(buildEoEvidenceCsv(dynamicPack)).toContain("DEMO-001");
  });
});
