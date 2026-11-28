/**
 * Lot-to-plot lineage. Pure functions only, so they can be tested without a database.
 *
 * The chain: plot → delivery (cherry kg) → parchment lot (pool) → outturn → graded lot (split) → sale (may split again).
 * A sale's clean kg is attributed back to deliveries in proportion to each delivery's cherry kg in the parchment lot.
 * All graded lots of one parchment lot share the same contributing plots; only the kg differ.
 */

export type DeliveryInLot = {
  deliveryId: string;
  farmerId: string;
  plotId: string;
  kgCherry: number;
  deliveredAt: Date;
};

export type Attribution = {
  plotId: string;
  farmerId: string;
  /** Clean coffee kg in the sale (or pack) that traces to this plot. */
  kgClean: number;
  deliveries: number;
  firstDelivery: Date;
  lastDelivery: Date;
};

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Attribute `kgClean` from a parchment lot back to the plots whose cherry went into it. */
export function attribute(kgClean: number, deliveries: DeliveryInLot[]): Attribution[] {
  const total = deliveries.reduce((s, d) => s + d.kgCherry, 0);
  if (total <= 0 || kgClean <= 0) return [];
  const byPlot = new Map<string, Attribution>();
  for (const d of deliveries) {
    const share = (d.kgCherry / total) * kgClean;
    const a = byPlot.get(d.plotId);
    if (a) {
      a.kgClean += share;
      a.deliveries += 1;
      if (d.deliveredAt < a.firstDelivery) a.firstDelivery = d.deliveredAt;
      if (d.deliveredAt > a.lastDelivery) a.lastDelivery = d.deliveredAt;
    } else {
      byPlot.set(d.plotId, { plotId: d.plotId, farmerId: d.farmerId, kgClean: share, deliveries: 1, firstDelivery: d.deliveredAt, lastDelivery: d.deliveredAt });
    }
  }
  return [...byPlot.values()].map((a) => ({ ...a, kgClean: round(a.kgClean, 3) })).sort((x, y) => y.kgClean - x.kgClean);
}

/** Merge attributions from several sales (e.g. every lot in a shipment). */
export function mergeAttributions(lists: Attribution[][]): Attribution[] {
  const m = new Map<string, Attribution>();
  for (const list of lists)
    for (const a of list) {
      const x = m.get(a.plotId);
      if (!x) m.set(a.plotId, { ...a });
      else {
        x.kgClean = round(x.kgClean + a.kgClean, 3);
        x.deliveries += a.deliveries;
        if (a.firstDelivery < x.firstDelivery) x.firstDelivery = a.firstDelivery;
        if (a.lastDelivery > x.lastDelivery) x.lastDelivery = a.lastDelivery;
      }
    }
  return [...m.values()].sort((x, y) => y.kgClean - x.kgClean);
}

export type CheckResult = { ok: boolean; label: string; detail: string };

/** Cherry → parchment, against the factory's configured ratio and tolerance. */
export function checkCherryToParchment(cherryKg: number, parchmentKg: number | null, ratio: number, tolerance: number): CheckResult & { expected: number; deviation: number | null } {
  const expected = round(cherryKg / ratio, 0);
  if (parchmentKg == null) return { ok: true, label: "Not weighed yet", detail: `Expect about ${expected.toLocaleString("en-KE")} kg parchment`, expected, deviation: null };
  const deviation = (parchmentKg - expected) / expected;
  const ok = Math.abs(deviation) <= tolerance;
  const pct = `${deviation >= 0 ? "+" : "−"}${Math.abs(deviation * 100).toFixed(1)}%`;
  return {
    ok,
    label: ok ? "Within tolerance" : `${pct} gap`,
    detail: `${parchmentKg.toLocaleString("en-KE")} kg recorded, ${expected.toLocaleString("en-KE")} kg expected at ${ratio} : 1 (±${(tolerance * 100).toFixed(1)}%)`,
    expected,
    deviation,
  };
}

/** Parchment → clean coffee. Typical hulling yields sit around 78–84%; outside that is flagged for a look. */
export function checkParchmentToClean(parchmentKg: number, cleanKg: number): CheckResult & { ratio: number } {
  const ratio = parchmentKg > 0 ? cleanKg / parchmentKg : 0;
  const ok = ratio >= 0.74 && ratio <= 0.86;
  return { ok, label: ok ? "Within range" : "Outside usual range", detail: `${(ratio * 100).toFixed(1)}% of parchment came out as clean coffee`, ratio };
}

/** Sales from a graded lot can't exceed what the outturn produced. */
export function checkSalesWithinGraded(gradedKg: number, soldKg: number[]): CheckResult & { sold: number; remaining: number } {
  const sold = round(soldKg.reduce((s, k) => s + k, 0));
  const remaining = round(gradedKg - sold);
  const ok = remaining >= -0.01;
  return { ok, label: ok ? (remaining > 0 ? `${remaining.toLocaleString("en-KE")} kg unsold` : "Fully sold") : "Oversold", detail: `${sold.toLocaleString("en-KE")} of ${gradedKg.toLocaleString("en-KE")} kg sold`, sold, remaining };
}

export type PlotForReadiness = {
  id: string;
  areaHa: number;
  geometryType: "point" | "polygon" | "none";
  checkStatus: "clear" | "recheck" | "flagged" | "unchecked";
  farmerConsent: boolean;
};

export type Readiness = {
  plots: number;
  geolocated: number;
  needsPolygon: number;
  clear: number;
  consented: number;
  blockers: string[];
  ready: boolean;
};

/**
 * EUDR readiness for a set of contributing plots. Kenya being low risk does not remove the need for
 * geolocation: every plot needs a point (≤ 4 ha) or a polygon (> 4 ha), a clear post-2020 check and consent to share.
 */
export function readiness(plots: PlotForReadiness[]): Readiness {
  const geolocated = plots.filter((p) => p.geometryType !== "none").length;
  const needsPolygon = plots.filter((p) => p.areaHa > 4 && p.geometryType !== "polygon").length;
  const clear = plots.filter((p) => p.checkStatus === "clear").length;
  const consented = plots.filter((p) => p.farmerConsent).length;
  const blockers: string[] = [];
  const missing = plots.length - geolocated;
  if (missing) blockers.push(`${missing} plot${missing === 1 ? "" : "s"} not geolocated`);
  if (needsPolygon) blockers.push(`${needsPolygon} plot${needsPolygon === 1 ? "" : "s"} over 4 ha ${needsPolygon === 1 ? "needs" : "need"} a polygon`);
  const notClear = plots.length - clear;
  if (notClear) blockers.push(`${notClear} plot${notClear === 1 ? "" : "s"} without a clear deforestation check`);
  const noConsent = plots.length - consented;
  if (noConsent) blockers.push(`${noConsent} farmer${noConsent === 1 ? "" : "s"} without recorded consent`);
  return { plots: plots.length, geolocated, needsPolygon, clear, consented, blockers, ready: plots.length > 0 && blockers.length === 0 };
}

export type PayoutRules = {
  usdToKes: number;
  millingMarketingPct: number;
  levyPct: number;
  premiumUsdPerKg: number;
  premiumFarmerShare: number;
};

export type PayoutLineCalc = { farmerId: string; kgCherry: number; grossKes: number; deductionsKes: number; premiumKes: number; advanceKes: number; netKes: number };

/**
 * Pay members of a parchment lot pro-rata by delivered cherry kg.
 * Gross = sale value in KES × member share; deductions = milling & marketing + levy; premium = traceability premium × farmer share.
 */
export function payoutLines(saleValueUsd: number, soldKgClean: number, members: { farmerId: string; kgCherry: number; advanceKes?: number }[], rules: PayoutRules): PayoutLineCalc[] {
  const totalCherry = members.reduce((s, m) => s + m.kgCherry, 0);
  if (totalCherry <= 0) return [];
  const grossTotalKes = saleValueUsd * rules.usdToKes;
  const premiumTotalKes = soldKgClean * rules.premiumUsdPerKg * rules.usdToKes * rules.premiumFarmerShare;
  return members.map((m) => {
    const share = m.kgCherry / totalCherry;
    const grossKes = round(grossTotalKes * share, 0);
    const deductionsKes = round(grossKes * (rules.millingMarketingPct + rules.levyPct), 0);
    const premiumKes = round(premiumTotalKes * share, 0);
    const advanceKes = round(m.advanceKes ?? 0, 0);
    return { farmerId: m.farmerId, kgCherry: round(m.kgCherry), grossKes, deductionsKes, premiumKes, advanceKes, netKes: grossKes - deductionsKes - advanceKes + premiumKes };
  });
}

/** Whole days between a sale and the payout. */
export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);
