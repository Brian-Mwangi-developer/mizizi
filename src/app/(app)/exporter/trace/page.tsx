import { Boxes, Factory, Landmark, Layers, Leaf, Scale, Search, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Id, Kv, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { MapLegend, PlotMap } from "@/components/app/plot-map";
import { PageSkeleton } from "@/components/app/skeletons";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db";
import { findTraceTarget, purchasedLots, traceSales } from "@/lib/data/exporter";
import { EO_EVIDENCE_NOTE, eoEvidenceForPlots } from "@/lib/eo/evidence";
import { day, kg, num, usd } from "@/lib/format";
import { logPackAccess } from "@/lib/packs/generate";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Trace a lot" };
export const instant = false;

export default function Page({ searchParams }: PageProps<"/exporter/trace">) {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Trace searchParams={searchParams} />
    </Suspense>
  );
}

async function Trace({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireOrg("exporter");
  const q = String((await searchParams).q ?? "").trim();
  const target = q ? await findTraceTarget(ctx.org.id, q) : null;
  const t = target ? await traceSales(target.saleIds) : null;
  const suggestions = q && target ? [] : (await purchasedLots(ctx.org.id)).slice(0, 6);
  const eo = t && t.lineages.length ? eoEvidenceForPlots(t.plots.map((p) => p.plot.code)) : [];

  if (t && t.lineages.length) {
    // Each trace is recorded in the cooperative's access log, so it can tell members who opened their data.
    const byCoop = new Map<string, { farmers: number; lots: string[] }>();
    for (const l of t.lineages) {
      const e = byCoop.get(l.coop.id) ?? { farmers: 0, lots: [] };
      e.farmers = Math.max(e.farmers, l.farmers);
      e.lots.push(l.graded.code);
      byCoop.set(l.coop.id, e);
    }
    await logPackAccess(db, [...byCoop.entries()].map(([coopOrgId, e]) => ({ coopOrgId, actorName: ctx.org.name, actorOrgId: ctx.org.id, action: "Opened lineage for purchased lot", subject: e.lots.join(", "), farmerCount: e.farmers })));
  }

  return (
    <div className="space-y-6">
      <form action="/exporter/trace" className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-primary" />
          <Input name="q" defaultValue={q} placeholder="Graded lot, sale, shipment, container or pack, e.g. AB-26-117" className="h-12 rounded-xl border-primary/40 pl-12 font-mono text-[15px]" aria-label="Lot, sale, container or pack ID" autoFocus={!q} />
        </div>
        <Button type="submit" className="h-12 px-6 text-[15px]">Trace</Button>
      </form>

      {!q || !t ? (
        <>
          <PageHeader title="Trace a lot" description={q ? `Nothing you bought matches “${q}”. Try a graded lot code like AA-26-117, a sale like S-26-0842, or a container number.` : "Search any lot you bought to see every plot, farmer share and mass balance check behind it."} />
          {suggestions.length ? (
            <Panel title="Your recent purchases" flush>
              <ul className="divide-y">
                {suggestions.map((s) => (
                  <li key={s.sale.id}>
                    <Link href={`/exporter/trace?q=${s.graded.code}`} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/60">
                      <Id className="font-semibold">{s.graded.code}</Id>
                      <span className="flex-1 text-sm text-muted-foreground">{s.coop.name} · {kg(s.sale.kgClean)}</span>
                      {s.readiness.ready ? <Status tone="ok">EUDR ready</Status> : <Status tone="warn">{s.readiness.blockers[0]}</Status>}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </>
      ) : (
        <>
          <PageHeader
            eyebrow={t.lineages.map((l) => `${l.graded.code}${l.kgClean < l.graded.kgClean ? ` · your ${num(l.kgClean)} of ${num(l.graded.kgClean)} kg` : ""}`).join(" + ")}
            title={`${num(t.kg)} kg traced to ${t.plots.length} plots, ${t.farmers} farmers`}
            description="Your share is traced pro-rata by kilograms through the miller's outturn and the cooperative's pooled deliveries."
            actions={
              t.readiness.ready ? (
                <Link href={`/exporter/packs/new?sales=${t.lineages.map((l) => l.sale.id).join(",")}`} className={buttonVariants({ className: "h-10 px-4" })}>
                  <ShieldCheck /> Build evidence pack
                </Link>
              ) : (
                <Status tone="err">Blocked: {t.readiness.blockers[0]}</Status>
              )
            }
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
            <div className="space-y-4">
              {t.lineages.map((l) => (
                <Panel key={l.sale.id} eyebrow="Chain of custody" title={l.graded.code}>
                  <ol className="space-y-0">
                    {[
                      { icon: Landmark, t: `Bought by ${ctx.org.name}`, d: `${l.sale.code} · ${l.sale.channel === "nce" ? "NCE" : "Direct sale"} · ${day(l.sale.soldOn)} · ${kg(l.kgClean)} at ${usd(l.sale.priceUsdPerKg)}/kg` },
                      { icon: Layers, t: `Graded lot ${l.graded.code}`, d: `${kg(l.graded.kgClean)} · outturn ${l.outturn.statementNo}` },
                      { icon: Factory, t: l.outturn.millName, d: `Milled ${day(l.outturn.milledOn)} · ${kg(l.outturnCleanKg)} clean from ${kg(l.parchment.parchmentKg)} parchment` },
                      { icon: Boxes, t: `Parchment lot ${l.parchment.code}`, d: `${l.factory.name} · ${l.coop.name}` },
                      { icon: Scale, t: `${num(l.deliveries.length)} deliveries`, d: `${day(l.productionFrom)} to ${day(l.productionTo)} · ${kg(l.cherryKg)} cherry` },
                      { icon: Leaf, t: `${l.attributions.length} plots · ${l.farmers} farmers`, d: `${l.coop.county ?? ""} County, Kenya` },
                    ].map((s, i, a) => (
                      <li key={s.t} className="flex gap-3">
                        <div className="flex flex-col items-center">
                          <span className="grid size-8 place-items-center rounded-lg bg-soft text-primary">
                            <s.icon className="size-4" />
                          </span>
                          {i < a.length - 1 ? <span className="w-px flex-1 bg-border" /> : null}
                        </div>
                        <div className="pb-4">
                          <p className="text-sm font-semibold">{s.t}</p>
                          <p className="text-[12.5px] text-muted-foreground">{s.d}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <div className="mt-1 border-t pt-3">
                    <Kv k="Cherry to parchment" v={l.checks.cherryParchment.ok ? <Status tone="ok" plain>{l.checks.cherryParchment.label}</Status> : <Status tone="err" plain>{l.checks.cherryParchment.label}</Status>} />
                    <Kv k="Parchment to clean" v={l.checks.parchmentClean.ok ? <Status tone="ok" plain>{l.checks.parchmentClean.label}</Status> : <Status tone="warn" plain>{l.checks.parchmentClean.label}</Status>} />
                    <Kv k="Graded lot sales" v={<Status tone={l.checks.sales.ok ? "ok" : "err"} plain>{l.checks.sales.label}</Status>} />
                  </div>
                </Panel>
              ))}
            </div>
            <div className="min-w-0 space-y-4">
              <PlotMap plots={t.plots.map((p) => ({ id: p.plot.id, code: p.plot.code, lat: p.plot.lat, lon: p.plot.lon, polygon: p.plot.polygon, status: p.plot.geometryType === "none" ? "unchecked" : p.plot.checkStatus }))} height={400} caption="contributing plots" />
              <MapLegend />
              {t.readiness.blockers.length ? (
                <ul className="space-y-1 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
                  {t.readiness.blockers.map((b) => (
                    <li key={b}>▲ {b}</li>
                  ))}
                </ul>
              ) : null}
              <Panel title="Contributing plots" action={<span className="text-xs text-muted-foreground">Farmer names stay out of EU packs</span>} flush>
                <TableWrap>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="pl-5">Plot</TableHead>
                        <TableHead>Farmer</TableHead>
                        <TableHead>Geometry</TableHead>
                        <TableHead className="text-right">Area</TableHead>
                        <TableHead className="text-right">Your kg</TableHead>
                        <TableHead className="pr-5">2020 check</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {t.plots.slice(0, 50).map((p) => (
                        <TableRow key={p.plotId}>
                          <TableCell className="pl-5"><Id>{p.plot.code}</Id></TableCell>
                          <TableCell className="text-muted-foreground">{p.farmerName}</TableCell>
                          <TableCell className="capitalize">{p.plot.geometryType === "none" ? <Status tone="err" plain>None</Status> : p.plot.geometryType}</TableCell>
                          <TableCell className="text-right tabular">{p.plot.areaHa} ha</TableCell>
                          <TableCell className="text-right tabular">{p.kgClean.toFixed(1)}</TableCell>
                          <TableCell className="pr-5">{p.plot.checkStatus === "clear" ? <Status tone="ok" plain>Clear</Status> : <Status tone="warn" plain>{p.plot.checkStatus === "unchecked" ? "Not checked" : "Re-check"}</Status>}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableWrap>
                {t.plots.length > 50 ? <p className="border-t px-5 py-3 text-sm text-muted-foreground">and {t.plots.length - 50} more plots, all included in the GeoJSON.</p> : null}
              </Panel>
              <Panel title="EO model evidence" action={<span className="text-xs text-muted-foreground">Advisory only</span>} flush>
                {eo.length ? (
                  <>
                    <TableWrap>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead className="pl-5">Plot</TableHead>
                            <TableHead>Source</TableHead>
                            <TableHead className="text-right">Coffee 2024</TableHead>
                            <TableHead>Forest loss after 2020</TableHead>
                            <TableHead className="pr-5">JRC 2020</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {eo.slice(0, 20).map((e) => (
                            <TableRow key={`${e.plotCode}:${e.sourceDataset}:${e.observedAt}`}>
                              <TableCell className="pl-5"><Id>{e.plotCode}</Id></TableCell>
                              <TableCell className="text-muted-foreground">{e.sourceDataset}</TableCell>
                              <TableCell className="text-right tabular">{e.coffeeProb2024.toFixed(3)}</TableCell>
                              <TableCell>{e.deforestationAfter2020 ? <Status tone="warn" plain>Detected</Status> : <Status tone="ok" plain>Not detected</Status>}</TableCell>
                              <TableCell className="pr-5">{e.gfc2020Available ? "Read" : "No pixel"}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableWrap>
                    <p className="border-t px-5 py-3 text-xs text-faint">{EO_EVIDENCE_NOTE}</p>
                  </>
                ) : (
                  <p className="px-5 py-5 text-sm text-muted-foreground">No model evidence is attached to these plot codes. The 2020 check above remains a human reviewer record.</p>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
