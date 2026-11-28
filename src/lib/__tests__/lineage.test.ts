import { describe, expect, it } from "vitest";
import { attribute, checkCherryToParchment, checkParchmentToClean, checkSalesWithinGraded, mergeAttributions, payoutLines, readiness } from "@/lib/lineage";

const d = (id: string, farmerId: string, plotId: string, kgCherry: number, day: number) => ({ deliveryId: id, farmerId, plotId, kgCherry, deliveredAt: new Date(Date.UTC(2026, 9, day)) });

describe("attribute", () => {
  const lot = [d("1", "f1", "p1", 60, 1), d("2", "f1", "p1", 40, 3), d("3", "f2", "p2", 100, 2), d("4", "f3", "p3", 200, 5)];

  it("splits clean kg pro-rata by cherry kg and keeps every contributing plot", () => {
    const a = attribute(1000, lot);
    expect(a.map((x) => x.plotId)).toEqual(["p3", "p1", "p2"]);
    expect(a.find((x) => x.plotId === "p1")!.kgClean).toBe(250);
    expect(a.find((x) => x.plotId === "p3")!.kgClean).toBe(500);
    expect(a.reduce((s, x) => s + x.kgClean, 0)).toBeCloseTo(1000, 6);
  });

  it("records the production window per plot", () => {
    const p1 = attribute(100, lot).find((x) => x.plotId === "p1")!;
    expect(p1.deliveries).toBe(2);
    expect(p1.firstDelivery.getUTCDate()).toBe(1);
    expect(p1.lastDelivery.getUTCDate()).toBe(3);
  });

  it("a part-lot sale traces to the same plots with smaller kg", () => {
    const whole = attribute(1000, lot);
    const part = attribute(227, lot);
    expect(part.map((x) => x.plotId).sort()).toEqual(whole.map((x) => x.plotId).sort());
    expect(part.reduce((s, x) => s + x.kgClean, 0)).toBeCloseTo(227, 2);
  });

  it("merges two sales from the same parchment lot without double-counting plots", () => {
    const merged = mergeAttributions([attribute(3720, lot), attribute(1800, lot)]);
    expect(merged).toHaveLength(3);
    expect(merged.reduce((s, x) => s + x.kgClean, 0)).toBeCloseTo(5520, 2);
  });

  it("returns nothing for an empty lot", () => expect(attribute(100, [])).toEqual([]));
});

describe("mass balance", () => {
  it("passes cherry → parchment within tolerance and flags a gap", () => {
    expect(checkCherryToParchment(53140, 9840, 5.4, 0.01).ok).toBe(true);
    const gap = checkCherryToParchment(53140, 9653, 5.4, 0.01);
    expect(gap.ok).toBe(false);
    expect(gap.label).toBe("−1.9% gap");
  });
  it("checks hulling yield", () => {
    expect(checkParchmentToClean(9840, 7940).ok).toBe(true);
    expect(checkParchmentToClean(9840, 6000).ok).toBe(false);
  });
  it("catches an oversold graded lot", () => {
    expect(checkSalesWithinGraded(2890, [1800, 1090]).label).toBe("Fully sold");
    expect(checkSalesWithinGraded(2890, [1800, 1200]).ok).toBe(false);
  });
});

describe("readiness", () => {
  const ok = { id: "a", areaHa: 0.8, geometryType: "point" as const, checkStatus: "clear" as const, farmerConsent: true };
  it("is ready when every plot is geolocated, clear and consented", () => expect(readiness([ok, { ...ok, id: "b", areaHa: 5.2, geometryType: "polygon" }]).ready).toBe(true));
  it("needs a polygon above 4 ha, even when a point exists", () => {
    const r = readiness([{ ...ok, areaHa: 5.2 }]);
    expect(r.ready).toBe(false);
    expect(r.blockers).toContain("1 plot over 4 ha needs a polygon");
  });
  it("blocks unmapped plots and missing consent (low risk is not no data)", () => {
    const r = readiness([{ ...ok, geometryType: "none" }, { ...ok, id: "c", farmerConsent: false }]);
    expect(r.blockers).toEqual(["1 plot not geolocated", "1 farmer without recorded consent"]);
  });
});

describe("payoutLines", () => {
  it("pays pro-rata, shows deductions and passes the premium share through", () => {
    const rules = { usdToKes: 129, millingMarketingPct: 0.08, levyPct: 0.04, premiumUsdPerKg: 0.3, premiumFarmerShare: 0.6 };
    const lines = payoutLines(10000, 2000, [{ farmerId: "a", kgCherry: 300 }, { farmerId: "b", kgCherry: 100, advanceKes: 500 }], rules);
    const a = lines[0];
    expect(a.grossKes).toBe(967500);
    expect(a.deductionsKes).toBe(116100);
    expect(a.premiumKes).toBe(34830);
    expect(a.netKes).toBe(967500 - 116100 + 34830);
    expect(lines[1].netKes).toBe(322500 - 38700 - 500 + 11610);
  });
});
