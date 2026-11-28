"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Status } from "@/components/app/parts";
import { PlotMap } from "@/components/app/plot-map";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { analyzePlotPolygonAction, updatePlotAction } from "@/lib/actions/coop";
import { EO_EVIDENCE_NOTE, type EoEvidence } from "@/lib/eo/evidence";
import type { EoAnalysis, PolygonPoint } from "@/lib/eo/analysis";
import type { CheckEvidence } from "@/db/schema/domain";
import { SatelliteCheckButton } from "./satellite-check";

type P = { id: string; code: string; lat: number | null; lon: number | null; areaHa: number; geometryType: string; polygon?: [number, number][] | null; checkStatus: "clear" | "recheck" | "flagged" | "unchecked" };

const LABEL = { clear: "Clear: no forest loss after 31 Dec 2020", recheck: "Needs re-check", flagged: "Flagged: possible forest loss", unchecked: "Not checked yet" } as const;

function defaultVertices(plot: P): PolygonPoint[] {
  const ring = plot.polygon ?? [];
  const open = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring;
  if (open.length >= 3) return open.map(([lon, lat]) => [lon, lat]);
  const lon = plot.lon ?? 36.9874;
  const lat = plot.lat ?? -0.4211;
  return [
    [lon, lat],
    [lon + 0.002, lat],
    [lon + 0.002, lat + 0.002],
    [lon, lat + 0.002],
  ];
}

function centre(points: PolygonPoint[]) {
  const lat = Math.round((points.reduce((s, p) => s + p[1], 0) / points.length) * 1e6) / 1e6;
  const lon = Math.round((points.reduce((s, p) => s + p[0], 0) / points.length) * 1e6) / 1e6;
  return { lat, lon };
}

export function PlotEditButton({ plot, evidence, satellite, satelliteReady = false }: { plot: P; evidence?: EoEvidence | null; satellite?: CheckEvidence | null; satelliteReady?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<P["checkStatus"]>(plot.checkStatus === "unchecked" ? "clear" : plot.checkStatus);
  const [mode, setMode] = useState<"point" | "polygon">(plot.geometryType === "polygon" ? "polygon" : "point");
  const [vertices, setVertices] = useState<PolygonPoint[]>(() => defaultVertices(plot));
  const [analysis, setAnalysis] = useState<EoAnalysis | null>(null);
  const [pending, start] = useTransition();
  const point = centre(vertices);
  const closed = [...vertices, vertices[0]];

  const setVertex = (i: number, axis: 0 | 1, value: string) => {
    setAnalysis(null);
    setVertices((xs) => xs.map((x, j) => (j === i ? ([axis === 0 ? Number(value) : x[0], axis === 1 ? Number(value) : x[1]] as PolygonPoint) : x)));
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className="h-7" />}>{plot.geometryType === "none" ? "Map" : "Edit"}</DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const intent = String(fd.get("intent") ?? "save");
            const lat = mode === "polygon" ? point.lat : Number(fd.get("lat"));
            const lon = mode === "polygon" ? point.lon : Number(fd.get("lon"));
            const source = mode === "polygon" ? "Uploaded plot polygon" : String(fd.get("source") ?? "");
            start(async () => {
              const r = await updatePlotAction({ plotId: plot.id, lat, lon, checkStatus: status, checkSource: source });
              if (!r.ok) return void toast.error(r.error);
              if (intent === "analyze" && mode === "polygon") {
                const a = await analyzePlotPolygonAction({ plotId: plot.id, areaHa: plot.areaHa, polygon: vertices });
                if (!a.ok) return void toast.error(a.error);
                setAnalysis(a.analysis);
                toast.success("EO analysis saved", { description: a.analysis.mode === "earth-engine" ? "Live Earth Engine signals are advisory. Reviewer sign-off is still required." : "Sample EO signals are advisory. Live analysis needs Earth Engine setup." });
              } else {
                toast.success(`${plot.code} updated`, { description: status === "clear" ? "Lots with this plot are one step closer to EU ready." : "Saved. Lots with this plot stay blocked until the check is clear." });
                setOpen(false);
              }
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Plot {plot.code}</DialogTitle>
            <DialogDescription>Enter the coffee plot boundary, not the homestead. Run the EO analysis to gather advisory signals; a reviewer still records the deforestation check.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <Field>
              <FieldLabel>Geometry</FieldLabel>
              <Select
                value={mode}
                onValueChange={(v) => {
                  setMode(v as "point" | "polygon");
                  setAnalysis(null);
                }}
                items={{ point: "Point (up to 4 ha)", polygon: "Polygon (boundary walk)" }}
              >
                <SelectTrigger className="h-10 w-full data-[size=default]:h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="point">Point (up to 4 ha)</SelectItem>
                  <SelectItem value="polygon">Polygon (boundary walk)</SelectItem>
                </SelectContent>
              </Select>
              <FieldDescription>{plot.areaHa > 4 ? "This plot is over 4 ha, so the EUDR needs a polygon." : "Points are accepted for plots up to 4 ha; polygons are stronger evidence."}</FieldDescription>
            </Field>
            {mode === "point" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field>
                  <FieldLabel htmlFor="lat">Latitude</FieldLabel>
                  <Input id="lat" name="lat" inputMode="decimal" defaultValue={plot.lat ?? ""} required placeholder="-0.42110" className="h-10 font-mono" />
                </Field>
                <Field>
                  <FieldLabel htmlFor="lon">Longitude</FieldLabel>
                  <Input id="lon" name="lon" inputMode="decimal" defaultValue={plot.lon ?? ""} required placeholder="36.98740" className="h-10 font-mono" />
                </Field>
              </div>
            ) : (
              <Field>
                <FieldLabel>Polygon corners</FieldLabel>
                <FieldDescription>Enter WGS84 longitude and latitude, clockwise or anticlockwise. The first corner is closed automatically.</FieldDescription>
                <div className="mt-2 space-y-2">
                  {vertices.map(([lon, lat], i) => (
                    <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                      <Input aria-label={`Corner ${i + 1} longitude`} inputMode="decimal" value={lon} onChange={(e) => setVertex(i, 0, e.target.value)} className="h-9 font-mono" />
                      <Input aria-label={`Corner ${i + 1} latitude`} inputMode="decimal" value={lat} onChange={(e) => setVertex(i, 1, e.target.value)} className="h-9 font-mono" />
                      <Button type="button" variant="outline" size="sm" className="h-9 px-2" onClick={() => setVertices((xs) => xs.filter((_, j) => j !== i))} disabled={vertices.length <= 3}>Remove</Button>
                    </div>
                  ))}
                </div>
                <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setVertices((xs) => [...xs, [point.lon + 0.001, point.lat + 0.001]])}>Add corner</Button>
                <div className="mt-3 overflow-hidden rounded-lg border">
                  <PlotMap plots={[{ id: plot.id, code: plot.code, lat: point.lat, lon: point.lon, polygon: closed, status }]} height={160} caption="polygon preview" />
                </div>
              </Field>
            )}
            {plot.geometryType !== "none" ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3">
                <p className="text-[13px] text-muted-foreground">Check this plot against the EU 2020 forest map and forest loss since 2021.</p>
                <SatelliteCheckButton plotIds={[plot.id]} ready={satelliteReady} label="Check by satellite" size="sm" onDone={() => setOpen(false)} />
              </div>
            ) : null}
            <Field>
              <FieldLabel>Deforestation check (by hand)</FieldLabel>
              <Select value={status} onValueChange={(v) => setStatus(v as P["checkStatus"])} items={LABEL}>
                <SelectTrigger className="h-10 w-full data-[size=default]:h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(LABEL) as P["checkStatus"][]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {mode === "point" ? (
              <Field>
                <FieldLabel htmlFor="source">Source</FieldLabel>
                <Input id="source" name="source" defaultValue="EU Forest Observatory (2020 baseline)" className="h-10" />
                <FieldDescription>Stored with today&apos;s date as evidence.</FieldDescription>
              </Field>
            ) : null}
          </FieldGroup>
          {analysis ? (
            <div className="mb-5 rounded-lg border bg-muted/40 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">EO analysis</p>
                <Status tone={analysis.mode === "earth-engine" ? "ok" : "warn"} plain>{analysis.mode === "earth-engine" ? "Live Earth Engine" : "Demo sample"}</Status>
              </div>
              <p className="mt-1 text-muted-foreground">{analysis.sourceDataset} · observed {analysis.observedAt}</p>
              <p className="mt-1 text-muted-foreground">Coffee 2024 probability {analysis.coffeeProb2024 == null ? "n/a" : analysis.coffeeProb2024.toFixed(3)} · coffee present {analysis.coffeePresence2024 ? "yes" : "no"}</p>
              <p className="mt-1 text-muted-foreground">Forest loss after 2020 {analysis.deforestationAfter2020 ? `detected (${analysis.lossYear ?? "year unknown"})` : "not detected"} · JRC 2020 {analysis.gfc2020Available ? "read" : "no pixel"}</p>
              <p className="mt-1 font-mono text-[11px] text-faint">{analysis.geometrySha256.slice(0, 16)}</p>
              <p className="mt-2 text-faint">{analysis.note}</p>
            </div>
          ) : null}
          {satellite ? (
            <div className="mb-5 rounded-lg border bg-muted/40 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold">Satellite check · Whisp (FAO)</p>
                {satellite.risk === "low" ? <Status tone="ok" plain>Low risk</Status> : satellite.risk === "high" ? <Status tone="err" plain>High risk</Status> : <Status tone="warn" plain>More info needed</Status>}
              </div>
              <p className="mt-1 text-muted-foreground">Forest loss after 31 Dec 2020: {satellite.disturbanceAfter2020 == null ? "not reported" : satellite.disturbanceAfter2020 ? "detected" : "none detected"}</p>
              <p className="mt-1 text-muted-foreground">Tree cover in the EU 2020 forest map: {satellite.forest2020Ha == null ? "–" : `${satellite.forest2020Ha.toFixed(2)} ha`} of {plot.areaHa} ha</p>
              <p className="mt-1 text-muted-foreground">Checked {satellite.checkedAt.slice(0, 10)} · {satellite.providerVersion}</p>
              <p className="mt-2 text-faint">Saved with the plot and included in evidence packs. A person decides when the result isn&apos;t low risk.</p>
            </div>
          ) : null}
          {evidence ? (
            <div className="mb-5 rounded-lg border bg-muted/40 p-3 text-xs">
              <p className="font-semibold">EO model signal (advisory)</p>
              <p className="mt-1 text-muted-foreground">{evidence.sourceDataset} · observed {evidence.observedAt}</p>
              <p className="mt-1 text-muted-foreground">Coffee 2024 {evidence.coffeeProb2024.toFixed(3)} · forest loss after 2020 {evidence.deforestationAfter2020 ? "Detected" : "Not detected"}</p>
              <p className="mt-2 text-faint">{EO_EVIDENCE_NOTE}</p>
            </div>
          ) : null}
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" name="intent" value="save" variant="outline" disabled={pending}>{pending ? <Spinner /> : null}Save plot</Button>
            {mode === "polygon" ? <Button type="submit" name="intent" value="analyze" disabled={pending}>{pending ? <Spinner /> : null}Save &amp; run EO analysis</Button> : null}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
