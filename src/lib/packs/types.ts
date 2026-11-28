import type { EoEvidence } from "@/lib/eo/evidence";
import type { CheckResult } from "@/lib/lineage";

export type PackLot = {
  saleCode: string;
  gradedCode: string;
  grade: string;
  kgClean: number;
  gradedKg: number;
  channel: "nce" | "direct";
  soldOn: string;
  priceUsdPerKg: number;
  coop: { name: string; registrationNo: string | null; licenceNo: string | null; licenceType: string | null; county: string | null };
  parchmentCode: string;
  factoryName: string;
  millName: string;
  outturnNo: string;
  milledOn: string;
  cherryKg: number;
  parchmentKg: number;
  outturnCleanKg: number;
  deliveries: number;
  farmers: number;
  plots: number;
  productionFrom: string;
  productionTo: string;
  checks: { cherryParchment: CheckResult; parchmentClean: CheckResult; sales: CheckResult };
};

export type PackPlot = {
  code: string;
  geometryType: "point" | "polygon" | "none";
  lat: number | null;
  lon: number | null;
  polygon: [number, number][] | null;
  areaHa: number;
  kgClean: number;
  checkStatus: "clear" | "recheck" | "flagged" | "unchecked";
  checkSource: string | null;
  checkedOn: string | null;
  productionFrom: string;
  productionTo: string;
  lots: string[];
  consent: boolean;
};

export type MassEdge = { edgeId: string; from: string; to: string; event: "pool" | "outturn" | "sale" | "pack"; kgIn: number; kgOut: number; at: string; by: string };

export type PackData = {
  id: string;
  code: string;
  version: number;
  supersedes: string | null;
  shipmentRef: string;
  container: string | null;
  route: string | null;
  operator: { name: string; country: string };
  exporter: { name: string; licenceNo: string | null; licenceType: string | null; county: string | null };
  generatedAt: Date;
  signedByName: string;
  verifyCode: string;
  certificateNo: string;
  verifyUrl: string;
  lots: PackLot[];
  plots: PackPlot[];
  edges: MassEdge[];
  eoEvidence: EoEvidence[];
  totals: { kg: number; plots: number; farmers: number; points: number; polygons: number; clear: number; consented: number; productionFrom: string; productionTo: string };
};
