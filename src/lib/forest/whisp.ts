import "server-only";
import type { CheckEvidence } from "@/db/schema/domain";

/**
 * Whisp (FAO / Forest Data Partnership): EUDR deforestation-risk analysis for plot geometries,
 * built on the EU JRC Global Forest Cover 2020 map, Global Forest Watch and other datasets, run on Google Earth Engine.
 * API: https://whisp.openforis.org/api/docs (free key: https://whisp.openforis.org/register)
 *
 * It is an input to due diligence, not a legal certificate: the result and its evidence are stored with the plot,
 * and "more information needed" sends the plot to a person for review instead of guessing.
 */

const BASE = process.env.WHISP_API_URL ?? "https://whisp.openforis.org";
const ID = "mizizi_plot_id";

export type WhispPlot = { id: string; lat: number | null; lon: number | null; polygon: [number, number][] | null };
export type WhispResult = { plotId: string; status: "clear" | "recheck" | "flagged"; evidence: CheckEvidence };

type Envelope = { code?: string; message?: string; cause?: string; data?: unknown };
type FeatureOut = { properties?: Record<string, unknown> };

export const whispConfigured = () => !!process.env.WHISP_API_KEY;

function geometry(p: WhispPlot) {
  if (p.polygon && p.polygon.length > 2) {
    const ring = [...p.polygon];
    const [a, b] = [ring[0]!, ring[ring.length - 1]!];
    if (a[0] !== b[0] || a[1] !== b[1]) ring.push(a); // GeoJSON rings must be closed
    return { type: "Polygon", coordinates: [ring] };
  }
  return { type: "Point", coordinates: [p.lon, p.lat] };
}

const yes = (v: unknown) => (v == null ? null : String(v).toLowerCase() === "yes");
const num = (v: unknown) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

/** Whisp's perennial-crop risk (coffee is a perennial crop) to our plot status. */
export function statusFor(risk: string): WhispResult["status"] {
  const r = risk.toLowerCase();
  if (r === "low") return "clear";
  if (r === "high") return "flagged";
  return "recheck"; // e.g. "more_info_needed": a person reviews it
}

async function call(path: string, init: RequestInit = {}): Promise<Envelope> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "x-api-key": process.env.WHISP_API_KEY ?? "", Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers },
    signal: AbortSignal.timeout(70_000),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as Envelope;
  if (!res.ok && !body.code) throw new Error(`Whisp HTTP ${res.status}`);
  return body;
}

function featuresOf(data: unknown): FeatureOut[] | null {
  if (data && typeof data === "object" && Array.isArray((data as { features?: unknown }).features)) return (data as { features: FeatureOut[] }).features;
  return null;
}

function tokenOf(data: unknown): string | null {
  if (data && typeof data === "object") for (const k of ["token", "jobToken", "id"]) if (typeof (data as Record<string, unknown>)[k] === "string") return (data as Record<string, string>)[k]!;
  return null;
}

/** Analyse up to 500 plots in one synchronous request (Whisp's sync limit), polling if Whisp queues it. */
export async function checkPlots(plots: WhispPlot[]): Promise<WhispResult[]> {
  if (!whispConfigured()) throw new Error("Whisp isn't connected yet: add WHISP_API_KEY to .env.local (free key at whisp.openforis.org/register).");
  const located = plots.filter((p) => (p.polygon && p.polygon.length > 2) || (p.lat != null && p.lon != null));
  if (!located.length) return [];
  if (located.length > 500) throw new Error("Check at most 500 plots at a time.");

  const payload = {
    type: "FeatureCollection",
    features: located.map((p) => ({ type: "Feature", properties: { [ID]: p.id }, geometry: geometry(p) })),
    analysisOptions: { externalIdColumn: ID, unitType: "ha", nationalCodes: ["ke"] },
  };
  let env = await call("/api/submit/geojson", { method: "POST", body: JSON.stringify(payload) });

  // Large or slow requests come back queued with a token: poll until done (within the function's time budget).
  const started = Date.now();
  while (env.code === "analysis_queued" || env.code === "analysis_processing") {
    const token = tokenOf(env.data);
    if (!token || Date.now() - started > 55_000) throw new Error("Whisp is still processing; try again in a minute.");
    await new Promise((r) => setTimeout(r, 3000));
    env = await call(`/api/status/${encodeURIComponent(token)}`);
  }
  if (env.code !== "analysis_completed") throw new Error(`Whisp: ${env.message ?? env.code ?? "analysis failed"}${env.cause ? ` (${env.cause})` : ""}`);

  const features = featuresOf(env.data) ?? [];
  const ids = new Set(located.map((p) => p.id));
  // Results don't carry a version; /api/config does. Recorded so the evidence names the exact analysis.
  const cfg = (await fetch(`${BASE}/api/config`, { signal: AbortSignal.timeout(10_000), cache: "no-store" }).then((r) => r.json()).catch(() => ({}))) as { openforisWhispVersion?: string };
  const version = cfg.openforisWhispVersion ? `openforis-whisp ${cfg.openforisWhispVersion}` : "openforis-whisp";
  const at = new Date().toISOString();

  return features.flatMap((f, i): WhispResult[] => {
    const props = f.properties ?? {};
    // Whisp copies our ID into the result; fall back to submission order if the column name changes.
    const id = [props[ID], props.external_id, props.externalId].map((v) => (v == null ? null : String(v))).find((v) => v && ids.has(v)) ?? located[i]?.id;
    if (!id) return [];
    const risk = String(props.risk_pcrop ?? props.risk ?? "more_info_needed");
    return [
      {
        plotId: id,
        status: statusFor(risk),
        evidence: { provider: "whisp", providerVersion: version, checkedAt: at, risk, disturbanceAfter2020: yes(props.Ind_04_disturbance_after_2020), forest2020Ha: num(props.GFC_TC_2020), raw: props },
      },
    ];
  });
}
