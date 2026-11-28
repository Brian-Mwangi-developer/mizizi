import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Id, Metric, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { MapLegend, PlotMap } from "@/components/app/plot-map";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { plotsForMap } from "@/lib/data/coop";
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
  const toCheck = Math.min(100, rows.filter((r) => r.plot.geometryType !== "none" && r.plot.checkStatus !== "clear").length);
  const attention = rows.filter((r) => r.plot.geometryType === "none" || r.plot.checkStatus !== "clear" || (r.plot.areaHa > 4 && r.plot.geometryType !== "polygon"));
  return (
    <div className="space-y-6">
      <PageHeader
        title="Plots & mapping"
        description="Plot geolocation is what makes a lot EUDR ready. A point for plots up to 4 ha, a polygon above. It must be the coffee plot, not the homestead or collection centre."
        actions={manager ? <SatelliteCheckButton ready={satelliteReady} label={`Check ${toCheck} plots by satellite`} /> : null}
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
                  <TableCell className="pr-5 text-right">{manager ? <PlotEditButton plot={{ id: r.plot.id, code: r.plot.code, lat: r.plot.lat, lon: r.plot.lon, areaHa: r.plot.areaHa, geometryType: r.plot.geometryType, checkStatus: r.plot.checkStatus }} satelliteReady={satelliteReady} /> : null}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
        {!attention.length ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">✓ Every plot is mapped and clear.</p> : null}
      </Panel>
    </div>
  );
}
