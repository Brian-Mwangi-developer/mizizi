import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Id, Metric, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { MapLegend, PlotMap } from "@/components/app/plot-map";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { plotsForMap } from "@/lib/data/coop";
import { EO_EVIDENCE, EO_EVIDENCE_NOTE, eoEvidenceForPlot } from "@/lib/eo/evidence";
import { day } from "@/lib/format";
import { canManageLots } from "@/lib/roles";
import { requireOrg } from "@/lib/session";
import { PlotEditButton } from "./plot-edit";
import { SatelliteCheckButton } from "./satellite-check";

export const metadata: Metadata = { title: "Plots & mapping" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Plots />
    </Suspense>
  );
}

async function Plots() {
  const ctx = await requireOrg("cooperative");
  const rows = await plotsForMap(ctx.org.id);
  const manager = canManageLots(ctx.role);
  const unmapped = rows.filter((r) => r.plot.geometryType === "none");
  const needPoly = rows.filter((r) => r.plot.areaHa > 4 && r.plot.geometryType !== "polygon");
  const satelliteReady = !!process.env.WHISP_API_KEY;
  const mapped = Math.min(500, rows.filter((r) => r.plot.geometryType !== "none").length);
  const order = { flagged: 0, recheck: 1, unchecked: 2, clear: 3 } as const;
  const checked = rows.filter((r) => r.plot.checkEvidence).sort((a, b) => order[a.plot.checkStatus] - order[b.plot.checkStatus] || a.plot.code.localeCompare(b.plot.code));
  const lastCheck = checked.map((r) => r.plot.checkEvidence!.checkedAt).sort().at(-1);
  const attention = rows.filter((r) => r.plot.geometryType === "none" || r.plot.checkStatus !== "clear" || (r.plot.areaHa > 4 && r.plot.geometryType !== "polygon"));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Plots & mapping"
        description="Plot geolocation is what makes a lot EUDR ready. A point for plots up to 4 ha, a polygon above. It must be the coffee plot, not the homestead or collection centre."
        actions={manager ? <SatelliteCheckButton all ready={satelliteReady} label={`Check all ${mapped} mapped plots by satellite`} /> : null}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Geolocated" value={`${Math.round(((rows.length - unmapped.length) / Math.max(rows.length, 1)) * 1000) / 10}%`} foot={`${rows.length - unmapped.length} of ${rows.length} plots`} />
        <Metric label="Clear after 2020" value={rows.filter((r) => r.plot.checkStatus === "clear").length} foot="No forest loss after 31 Dec 2020" tone="ok" />
        <Metric label="Need re-check" value={rows.filter((r) => r.plot.checkStatus === "recheck").length} tone="warn" foot="Boundary or evidence changed" />
        <Metric label="Not mapped" value={unmapped.length} tone={unmapped.length ? "err" : "ok"} foot={needPoly.length ? `${needPoly.length} large ${needPoly.length === 1 ? "plot needs a polygon" : "plots need polygons"}` : "Polygons in place for plots over 4 ha"} />
      </div>
      <div className="space-y-3">
        <PlotMap plots={rows.map((r) => ({ id: r.plot.id, code: r.plot.code, lat: r.plot.lat, lon: r.plot.lon, polygon: r.plot.polygon, status: r.plot.geometryType === "none" ? "unchecked" : r.plot.checkStatus }))} height={460} />
        <MapLegend />
      </div>
      <Panel eyebrow="Needs attention" title={`${attention.length} plots`} flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Plot</TableHead>
                <TableHead>Member</TableHead>
                <TableHead className="text-right">Area</TableHead>
                <TableHead>Geometry</TableHead>
                <TableHead>Check</TableHead>
                <TableHead>Checked</TableHead>
                <TableHead className="pr-5 text-right"><span className="sr-only">Action</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {attention.map((r) => (
                <TableRow key={r.plot.id}>
                  <TableCell className="pl-5"><Id className="font-semibold">{r.plot.code}</Id></TableCell>
                  <TableCell><Link href={`/coop/members/${r.plot.farmerId}`} className="hover:underline">{r.farmerName}</Link></TableCell>
                  <TableCell className="text-right tabular">{r.plot.areaHa} ha</TableCell>
                  <TableCell>{r.plot.geometryType === "none" ? <Status tone="err" plain>No location</Status> : r.plot.areaHa > 4 && r.plot.geometryType !== "polygon" ? <Status tone="warn" plain>Point, needs polygon</Status> : <span className="capitalize">{r.plot.geometryType}</span>}</TableCell>
                  <TableCell>{r.plot.checkStatus === "clear" ? <Status tone="ok">Clear</Status> : r.plot.checkStatus === "unchecked" ? <Status tone="neutral">Not checked</Status> : r.plot.checkStatus === "flagged" ? <Status tone="err">Flagged</Status> : <Status tone="warn">Re-check</Status>}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {day(r.plot.checkedOn)}
                    {r.plot.checkEvidence ? <span className="block text-xs">Satellite · risk {r.plot.checkEvidence.risk.replaceAll("_", " ")}</span> : r.plot.checkedOn ? <span className="block text-xs">Recorded by hand</span> : null}
                  </TableCell>
                  <TableCell className="pr-5 text-right">{manager ? <PlotEditButton plot={{ id: r.plot.id, code: r.plot.code, lat: r.plot.lat, lon: r.plot.lon, areaHa: r.plot.areaHa, geometryType: r.plot.geometryType, polygon: r.plot.polygon, checkStatus: r.plot.checkStatus }} evidence={eoEvidenceForPlot(r.plot.code)} satellite={r.plot.checkEvidence} satelliteReady={satelliteReady} /> : null}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        {!attention.length ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">✓ Every plot is mapped and clear.</p> : null}
      </Panel>
      <Panel
        eyebrow="Satellite evidence · Whisp (FAO)"
        title={checked.length ? `${checked.length} plots checked · ${checked.filter((r) => r.plot.checkStatus === "clear").length} clear · ${checked.filter((r) => r.plot.checkStatus === "recheck").length} for review · ${checked.filter((r) => r.plot.checkStatus === "flagged").length} flagged` : "No satellite checks yet"}
        action={lastCheck ? <span className="text-xs text-muted-foreground">Last run {day(lastCheck.slice(0, 10))} · {checked[0]?.plot.checkEvidence?.providerVersion}</span> : null}
        flush
      >
        {checked.length ? (
          <TableWrap>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Plot</TableHead>
                  <TableHead>Member</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>Whisp risk (coffee)</TableHead>
                  <TableHead>Forest loss after 2020</TableHead>
                  <TableHead className="text-right">Tree cover 2020 (EU map)</TableHead>
                  <TableHead>Geometry</TableHead>
                  <TableHead className="pr-5 text-right"><span className="sr-only">Details</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {checked.slice(0, 60).map((r) => {
                  const e = r.plot.checkEvidence!;
                  return (
                    <TableRow key={r.plot.id}>
                      <TableCell className="pl-5"><Id className="font-semibold">{r.plot.code}</Id></TableCell>
                      <TableCell><Link href={`/coop/members/${r.plot.farmerId}`} className="hover:underline">{r.farmerName}</Link></TableCell>
                      <TableCell>{r.plot.checkStatus === "clear" ? <Status tone="ok">Clear</Status> : r.plot.checkStatus === "flagged" ? <Status tone="err">Flagged</Status> : <Status tone="warn">Needs review</Status>}</TableCell>
                      <TableCell className="capitalize">{e.risk.replaceAll("_", " ")}</TableCell>
                      <TableCell>{e.disturbanceAfter2020 == null ? <span className="text-muted-foreground">Not reported</span> : e.disturbanceAfter2020 ? <Status tone="err" plain>Detected</Status> : <Status tone="ok" plain>None detected</Status>}</TableCell>
                      <TableCell className="text-right tabular">{e.forest2020Ha == null ? "–" : `${e.forest2020Ha.toFixed(2)} ha`}</TableCell>
                      <TableCell className="capitalize text-muted-foreground">{r.plot.geometryType}</TableCell>
                      <TableCell className="pr-5 text-right">{manager ? <PlotEditButton plot={{ id: r.plot.id, code: r.plot.code, lat: r.plot.lat, lon: r.plot.lon, areaHa: r.plot.areaHa, geometryType: r.plot.geometryType, polygon: r.plot.polygon, checkStatus: r.plot.checkStatus }} satellite={e} satelliteReady={satelliteReady} /> : null}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableWrap>
        ) : (
          <p className="px-5 py-10 text-center text-sm text-muted-foreground">Run the satellite check to compare each plot with the EU 2020 forest map and forest loss since 2021.</p>
        )}
        {checked.length > 60 ? <p className="border-t px-5 py-3 text-sm text-muted-foreground">Showing the 60 that need attention first, of {checked.length}. Every result is saved on its plot and goes into evidence packs.</p> : null}
        <p className="border-t px-5 py-3 text-xs text-muted-foreground">An input to due diligence, not a certificate. “More info needed” goes to a person; nothing uncertain is cleared automatically.</p>
      </Panel>
      <Panel eyebrow="Pilot registry" title="EO model evidence" action={<span className="text-xs text-muted-foreground">Advisory only</span>} flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Plot code</TableHead>
                <TableHead>Dataset</TableHead>
                <TableHead className="text-right">Coffee 2024</TableHead>
                <TableHead>Forest loss after 2020</TableHead>
                <TableHead className="pr-5">Geometry</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {EO_EVIDENCE.slice(0, 8).map((e) => (
                <TableRow key={`${e.plotCode}:${e.sourceDataset}:${e.observedAt}`}>
                  <TableCell className="pl-5"><Id>{e.plotCode}</Id></TableCell>
                  <TableCell className="text-muted-foreground">{e.sourceDataset}</TableCell>
                  <TableCell className="text-right tabular">{e.coffeeProb2024.toFixed(3)}</TableCell>
                  <TableCell>{e.deforestationAfter2020 ? <Status tone="warn" plain>Detected</Status> : <Status tone="ok" plain>Not detected</Status>}</TableCell>
                  <TableCell className="pr-5 font-mono text-xs text-faint">{e.geometrySha256.slice(0, 10)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        <p className="border-t px-5 py-3 text-xs text-faint">{EO_EVIDENCE_NOTE} Pilot rows are not linked to member plots until imported and reviewed. {EO_EVIDENCE.length} rows in the registry.</p>
      </Panel>
    </div>
  );
}
