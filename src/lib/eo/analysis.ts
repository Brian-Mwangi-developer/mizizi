import { spawn } from "node:child_process";
import { createHash } from "node:crypto";

export type PolygonPoint = [number, number];

export type EoAnalysis = {
  mode: "earth-engine" | "demo-sample";
  plotCode: string;
  sourceDataset: string;
  observedAt: string;
  coffeeProb2020: number | null;
  coffeeProb2024: number | null;
  coffeePresence2024: boolean;
  deforestationAfter2020: boolean;
  gfc2020Available: boolean;
  lossYear: number | null;
  ndviMedian2024: number | null;
  geometrySha256: string;
  distanceM: number | null;
  note: string;
};

export type AnalyzePolygonInput = {
  plotCode: string;
  areaHa: number;
  polygon: PolygonPoint[];
};

const todayEat = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

export function normalizePolygon(points: PolygonPoint[]): PolygonPoint[] {
  const ring = points.map(([lon, lat]) => [Number(lon), Number(lat)] as PolygonPoint);
  if (ring.length < 3) throw new Error("A polygon needs at least three corners.");
  if (ring.length > 200) throw new Error("Use fewer than 200 corners.");
  for (const [lon, lat] of ring) {
    if (!Number.isFinite(lon) || !Number.isFinite(lat)) throw new Error("Polygon corners must be numbers.");
    if (lat < -4.8 || lat > 5.1 || lon < 33.9 || lon > 41.95) throw new Error("A corner is outside Kenya.");
  }
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
  return ring;
}

export function demoAnalysis(input: AnalyzePolygonInput, ring: PolygonPoint[]): EoAnalysis {
  const digest = createHash("sha256").update(JSON.stringify(ring)).digest("hex");
  const fraction = (start: number, length: number) => Number.parseInt(digest.slice(start, start + length), 16) / (16 ** length - 1);
  const coffeeProb2024 = fraction(0, 6);
  const loss = fraction(6, 2) < 0.12;
  return {
    mode: "demo-sample",
    plotCode: input.plotCode,
    sourceDataset: "demo-derived-sample",
    observedAt: todayEat(),
    coffeeProb2020: fraction(12, 6),
    coffeeProb2024,
    coffeePresence2024: coffeeProb2024 >= 0.33,
    deforestationAfter2020: loss,
    gfc2020Available: false,
    lossYear: loss ? 2021 + Math.floor(fraction(8, 2) * 5) : null,
    ndviMedian2024: fraction(16, 6),
    geometrySha256: digest,
    distanceM: null,
    note: "Live Earth Engine analysis is not configured. These deterministic sample signals must not be used for compliance.",
  };
}

function runPython(input: AnalyzePolygonInput, ring: PolygonPoint[]): Promise<EoAnalysis> {
  const python = process.env.ML_PYTHON || process.env.PYTHON || "python3";
  const payload = { plotCode: input.plotCode, areaHa: input.areaHa, polygon: ring };
  return new Promise((resolve, reject) => {
    const child = spawn(python, ["-m", "ml.analyze"], {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => child.kill("SIGTERM"), 90_000);
    child.stdout.on("data", (chunk) => (stdout += String(chunk)));
    child.stderr.on("data", (chunk) => (stderr += String(chunk)));
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new Error(stderr.trim().slice(0, 300) || `Python exited with ${code}`));
      try {
        const line = stdout.split("\n").filter((x) => x.trim().startsWith("{")).at(-1);
        if (!line) throw new Error("No analysis JSON returned");
        const parsed = JSON.parse(line) as EoAnalysis;
        if (parsed.mode !== "earth-engine") throw new Error("Unexpected analysis response");
        resolve(parsed);
      } catch (error) {
        reject(error);
      }
    });
    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

export async function analyzePolygon(input: AnalyzePolygonInput): Promise<EoAnalysis> {
  const ring = normalizePolygon(input.polygon);
  try {
    return await runPython(input, ring);
  } catch {
    return demoAnalysis(input, ring);
  }
}

export const analysisSummary = (a: EoAnalysis) => `${a.sourceDataset} · coffee ${a.coffeeProb2024 == null ? "n/a" : a.coffeeProb2024.toFixed(3)} · forest loss after 2020: ${a.deforestationAfter2020 ? `yes (${a.lossYear ?? "year unknown"})` : "not detected"} · advisory only`;

export const encodeAnalysis = (analysis: EoAnalysis) => `EO:${JSON.stringify({ summary: analysisSummary(analysis), analysis })}`;

export function decodeAnalysis(source: string | null | undefined): { summary: string; analysis: EoAnalysis } | null {
  if (!source?.startsWith("EO:")) return null;
  try {
    const parsed = JSON.parse(source.slice(3)) as { summary?: unknown; analysis?: EoAnalysis };
    if (typeof parsed.summary !== "string" || !parsed.analysis?.sourceDataset || !parsed.analysis?.geometrySha256) return null;
    return { summary: parsed.summary, analysis: parsed.analysis };
  } catch {
    return null;
  }
}

export const checkSourceSummary = (source: string | null | undefined) => decodeAnalysis(source)?.summary ?? source ?? "";
