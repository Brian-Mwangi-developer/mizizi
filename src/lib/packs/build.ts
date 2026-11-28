import { createHash } from "node:crypto";
import { checkSourceSummary } from "@/lib/eo/analysis";
import type { PackData } from "./types";

export const sha256 = (buf: Buffer | string) => createHash("sha256").update(buf).digest("hex");

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const csv = (rows: unknown[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\n") + "\n";

/**
 * Plot geolocation for TRACES. GeoJSON uses [lon, lat]. Points for plots up to 4 ha, polygons above.
 * Property names follow our reading of the TRACES GeoJSON guidance (ProductionPlace, ProducerCountry, Area);
 * verify against the current specification before relying on them. No farmer names or IDs are included.
 */
export function buildGeojson(p: PackData): string {
  const features = p.plots
    .filter((pl) => pl.geometryType !== "none")
    .map((pl) => ({
      type: "Feature",
      geometry:
        pl.geometryType === "polygon" && pl.polygon
          ? { type: "Polygon", coordinates: [pl.polygon.map(([lon, lat]) => [round6(lon), round6(lat)])] }
          : { type: "Point", coordinates: [round6(pl.lon!), round6(pl.lat!)] },
      properties: {
        ProductionPlace: pl.code,
        ProducerCountry: "KE",
        Area: pl.areaHa,
        "mizizi:lots": pl.lots,
        "mizizi:kg_in_shipment": pl.kgClean,
        "mizizi:production_from": pl.productionFrom,
        "mizizi:production_to": pl.productionTo,
        "mizizi:deforestation_check": pl.checkStatus === "clear" ? "no_loss_after_2020-12-31" : pl.checkStatus,
        "mizizi:check_source": checkSourceSummary(pl.checkSource),
        "mizizi:checked_on": pl.checkedOn,
      },
    }));
  return JSON.stringify({ type: "FeatureCollection", features }, null, 2) + "\n";
}
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

export function buildSuppliersCsv(p: PackData): string {
  const rows: unknown[][] = [["role", "name", "country", "registration", "licence_type", "licence_ref", "county", "step", "dates"]];
  const seen = new Set<string>();
  for (const l of p.lots) {
    const add = (r: unknown[]) => {
      const k = r.slice(0, 2).join("|");
      if (seen.has(k)) return;
      seen.add(k);
      rows.push(r);
    };
    add(["producer_group", l.coop.name, "KE", l.coop.registrationNo, l.coop.licenceType, l.coop.licenceNo, l.coop.county, "collection and wet milling", `${l.productionFrom}..${l.productionTo}`]);
    add(["wet_mill", l.factoryName, "KE", "", "", "", l.coop.county, "pulping and drying", `${l.productionFrom}..${l.productionTo}`]);
    add(["dry_mill", l.millName, "KE", "", "milling", "", "", "hulling and grading", l.milledOn]);
    add(["exchange", l.channel === "nce" ? "Nairobi Coffee Exchange" : "Direct sale", "KE", "", "", "", "Nairobi", "sale", l.soldOn]);
  }
  rows.push(["trader", p.exporter.name, "KE", "", p.exporter.licenceType, p.exporter.licenceNo, p.exporter.county, "purchase and export", p.lots.map((l) => l.soldOn).sort()[0]]);
  rows.push(["operator", p.operator.name, p.operator.country, "", "", "", "", "placing on EU market", ""]);
  return csv(rows);
}

export function buildMassBalanceCsv(p: PackData): string {
  return csv([["edge_id", "from", "to", "event", "kg_in", "kg_out", "ratio", "recorded_at", "recorded_by"], ...p.edges.map((e) => [e.edgeId, e.from, e.to, e.event, e.kgIn, e.kgOut, e.kgIn > 0 ? (e.kgOut / e.kgIn).toFixed(4) : "", e.at, e.by])]);
}

export function buildEoEvidenceCsv(p: PackData): string {
  return csv([
    ["plot_code", "source_dataset", "source_id", "observed_at", "coffee_prob_2020", "coffee_prob_2024", "coffee_presence_2024", "deforestation_after_2020", "gfc2020_available", "loss_year", "geometry_sha256", "distance_m", "decision_use"],
    ...p.eoEvidence.map((e) => [e.plotCode, e.sourceDataset, e.sourceId, e.observedAt, e.coffeeProb2020.toFixed(6), e.coffeeProb2024.toFixed(6), e.coffeePresence2024, e.deforestationAfter2020, e.gfc2020Available, e.lossYear, e.geometrySha256, e.distanceM, "advisory_only_not_eudr_decision"]),
  ]);
}

export function buildManifest(p: PackData, files: { name: string; sha256: string; size: number }[]): string {
  return (
    JSON.stringify(
      {
        pack: p.code,
        version: p.version,
        supersedes: p.supersedes,
        shipment: p.shipmentRef,
        operator: p.operator.name,
        issuer: p.exporter.name,
        generated_at: p.generatedAt.toISOString(),
        signed_by: p.signedByName,
        certificate: p.certificateNo,
        verify_code: p.verifyCode,
        verify_url: p.verifyUrl,
        files: Object.fromEntries(files.map((f) => [f.name, { sha256: f.sha256, bytes: f.size }])),
      },
      null,
      2,
    ) + "\n"
  );
}
