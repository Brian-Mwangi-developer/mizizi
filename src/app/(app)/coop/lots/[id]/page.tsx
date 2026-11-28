import { ArrowRight, Boxes, Layers, Leaf, Scale, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EvidenceStatus, MassStatus, StageStatus } from "@/components/app/lot-bits";
import { Id, Kv, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { MapLegend, PlotMap } from "@/components/app/plot-map";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exporters, lotDetail } from "@/lib/data/coop";
import { day, kg, pct, usd } from "@/lib/format";
import { checkParchmentToClean } from "@/lib/lineage";
import { canManageLots } from "@/lib/roles";
import { requireOrg } from "@/lib/session";
import { cn } from "cn";
import { OutturnForm, PrepareRunDialog, SaleDialog, WeighForm } from "./lot-forms";

export const metadata: Metadata = { title: "Lot" };
export const instant = false;

export default function Page({ params }: PageProps<"/coop/lots/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Lot params={params} />
    </Suspense>
  );
}

const STAGES = ["Deliveries", "Pooled", "At dry mill", "Outturn entered", "Sold", "Paid"];

async function Lot({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg("cooperative");
  const { id } = await params;
  const d = await lotDetail(ctx.org.id, id);
  if (!d) notFound();
  const s = d.summary;
  const manager = canManageLots(ctx.role);
  const stageIdx = { collecting: 0, drying: 1, at_mill: 2, milled: 3, sold: 4 }[s.status] + (d.payout?.status === "paid" ? 1 : 0);
  const clean = d.graded.reduce((a, g) => a + g.kgClean, 0);
  const pc = d.lot.parchmentKg && clean > 0 ? checkParchmentToClean(d.lot.parchmentKg, clean) : null;
  const buyers = d.graded.length ? await exporters() : [];
  const totalKg = d.contributors.reduce((a, c) => a + c.kg, 0);
  const unsoldKg = d.graded.reduce((a, g) => a + Math.max(0, g.kgClean - d.sales.filter((x) => x.gradedLotId === g.id).reduce((b, x) => b + x.kgClean, 0)), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Parchment lot · ${d.factory.name}`}
        title={<span className="font-mono tracking-[-0.04em]">{d.lot.code}</span>}
        description={`Pooled from ${s.deliveries.toLocaleString("en-KE")} deliveries by ${s.farmers} farmers, ${day(d.lot.pooledFrom)} to ${day(d.lot.pooledTo)}.${d.outturn ? ` Milled at ${d.outturn.millName} into ${d.graded.length} graded lots.` : ""}`}
        actions={<StageStatus status={s.status} />}
      />

      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6" aria-label="Lot stages">
        {STAGES.map((st, i) => (
          <li key={st} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-[13px] font-medium", i < stageIdx ? "border-transparent bg-soft text-primary" : i === stageIdx ? "border-primary bg-card text-primary ring-1 ring-primary" : "bg-card text-faint")}>
            <span className={cn("grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold", i < stageIdx ? "bg-primary text-primary-foreground" : "border")}>{i < stageIdx ? "✓" : i + 1}</span>
            {st}
          </li>
        ))}
      </ol>

      <Panel eyebrow="Lineage" title="Plot to delivery to parchment to graded lots" action={<EvidenceStatus lot={s} />}>
        <div className="flex flex-col items-stretch gap-2 lg:flex-row lg:items-center">
          <Node icon={Leaf} title={`${s.readiness.plots} plots`} sub={`${s.readiness.geolocated} geolocated · ${s.readiness.clear} clear`} />
          <Edge label="delivered" />
          <Node icon={Scale} title={`${s.deliveries.toLocaleString("en-KE")} deliveries`} sub={`${kg(s.cherryKg)} cherry`} />
          <Edge label={`÷ ${d.factory.cherryToParchment}`} />
          <Node icon={Boxes} title={d.lot.code} sub={d.lot.parchmentKg ? `${kg(d.lot.parchmentKg)} parchment` : "Drying, not weighed"} mono />
          <Edge label="outturn" />
          <div className="flex flex-1 flex-col gap-2">
            {d.graded.length ? (
              d.graded.map((g) => <Node key={g.id} icon={Layers} title={g.code} sub={`${kg(g.kgClean)} · ${pct(clean ? g.kgClean / clean : 0)}`} mono />)
            ) : (
              <Node icon={Layers} title="Graded lots" sub="After the outturn" muted />
            )}
          </div>
        </div>
        {s.readiness.blockers.length ? (
          <ul className="mt-4 space-y-1 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
            {s.readiness.blockers.map((b) => (
              <li key={b}>▲ {b}. This lot can&apos;t go into an EU evidence pack until it&apos;s fixed.</li>
            ))}
          </ul>
        ) : null}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        {d.outturn ? (
          <Panel eyebrow="Outturn statement" title={`${d.outturn.millName} · ${d.outturn.statementNo}`} action={<span className="text-sm text-muted-foreground">{day(d.outturn.milledOn)}</span>} flush>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Grade</TableHead>
                    <TableHead>Graded lot</TableHead>
                    <TableHead className="text-right">Clean kg</TableHead>
                    <TableHead className="text-right">Share</TableHead>
                    <TableHead className="pr-5 text-right">Sold</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.graded.map((g) => {
                    const sold = d.sales.filter((x) => x.gradedLotId === g.id).reduce((a, x) => a + x.kgClean, 0);
                    return (
                      <TableRow key={g.id}>
                        <TableCell className="pl-5 font-semibold">{g.grade}</TableCell>
                        <TableCell><Id>{g.code}</Id></TableCell>
                        <TableCell className="text-right tabular">{kg(g.kgClean)}</TableCell>
                        <TableCell className="text-right tabular">{pct(clean ? g.kgClean / clean : 0)}</TableCell>
                        <TableCell className="pr-5 text-right">{sold >= g.kgClean ? <Status tone="ok" plain>Fully sold</Status> : sold ? <Status tone="info" plain>{kg(sold)}</Status> : <Status tone="neutral" plain>Unsold</Status>}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableWrap>
          </Panel>
        ) : s.status === "at_mill" ? (
          <Panel eyebrow="Next step" title="Enter the outturn statement">
            {manager ? <OutturnForm lotId={d.lot.id} millName={d.lot.millName ?? "Central Dry Mill"} parchmentKg={d.lot.parchmentKg ?? 0} /> : <p className="text-sm text-muted-foreground">Your factory manager enters the miller&apos;s statement.</p>}
          </Panel>
        ) : (
          <Panel eyebrow="Next step" title="Weigh the dry parchment">
            {manager ? <WeighForm lotId={d.lot.id} expected={s.mass.expected} /> : <p className="text-sm text-muted-foreground">Your factory manager records the parchment weight.</p>}
          </Panel>
        )}

        <Panel eyebrow="Mass balance" title={s.mass.ok && (!pc || pc.ok) ? "Every kilogram accounted for" : "Check the weights"}>
          <Kv k="Cherry in" v={kg(s.cherryKg)} />
          <Kv k={`Parchment expected (÷ ${d.factory.cherryToParchment})`} v={kg(s.mass.expected)} />
          <Kv k="Parchment recorded" v={<span className="inline-flex items-center gap-2">{kg(d.lot.parchmentKg)} <MassStatus lot={s} /></span>} />
          <Kv k="Clean coffee out" v={clean ? kg(clean) : "–"} />
          <Kv k="Parchment to clean" v={pc ? (pc.ok ? <Status tone="ok" plain>{pct(pc.ratio, 1)}</Status> : <Status tone="warn" plain>{pct(pc.ratio, 1)}</Status>) : "–"} />
          <p className={cn("mt-3 rounded-lg px-3 py-2 text-[13px]", s.mass.ok ? "bg-ok-soft text-ok" : "bg-destructive/10 text-destructive")}>
            {s.parchmentKg == null ? "◷ Weigh the parchment to check the cherry ratio." : s.mass.ok ? `✓ Within ±${(d.factory.tolerance * 100).toFixed(1)}% of the factory ratio. Ratios are set per factory.` : `✕ ${s.mass.detail}. Investigate before selling.`}
          </p>
        </Panel>
      </div>

      {d.graded.length ? (
        <Panel title="Sales" action={manager ? <SaleDialog graded={d.graded.map((g) => ({ id: g.id, code: g.code, left: g.kgClean - d.sales.filter((x) => x.gradedLotId === g.id).reduce((a, x) => a + x.kgClean, 0) }))} buyers={buyers} /> : null} flush>
          {d.sales.length ? (
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Sale</TableHead>
                    <TableHead>Graded lot</TableHead>
                    <TableHead>Channel</TableHead>
                    <TableHead>Buyer</TableHead>
                    <TableHead className="text-right">Kg</TableHead>
                    <TableHead className="text-right">Price</TableHead>
                    <TableHead className="pr-5">Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.sales.map((x) => (
                    <TableRow key={x.id}>
                      <TableCell className="pl-5"><Id>{x.code}</Id></TableCell>
                      <TableCell><Id>{d.graded.find((g) => g.id === x.gradedLotId)?.code}</Id></TableCell>
                      <TableCell>{x.channel === "nce" ? "NCE auction" : "Direct sale"}</TableCell>
                      <TableCell>{x.buyerName}{x.buyerOrgId ? <span className="ml-1.5 text-xs text-primary">· on Mizizi Trace</span> : null}</TableCell>
                      <TableCell className="text-right tabular">{kg(x.kgClean)}</TableCell>
                      <TableCell className="text-right tabular">{usd(x.priceUsdPerKg)}/kg</TableCell>
                      <TableCell className="pr-5 whitespace-nowrap text-muted-foreground">{day(x.soldOn)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableWrap>
          ) : (
            <p className="px-5 py-8 text-center text-sm text-muted-foreground">No sales recorded yet. Record each sale against the graded lot the buyer took, even part of it.</p>
          )}
          {d.payout ? (
            <Link href={`/coop/payouts/${d.payout.id}`} className="flex items-center gap-2 border-t px-5 py-3.5 text-sm font-medium text-primary hover:bg-muted/60">
              <Wallet className="size-4" /> Payout run {d.payout.code} · {d.payout.status === "paid" ? "paid" : d.payout.status === "approved" ? "approved, ready to send" : "waiting for approval"}
              <ArrowRight className="ml-auto size-4" />
            </Link>
          ) : d.sales.length ? (
            <div className="flex flex-wrap items-center gap-3 border-t px-5 py-3.5">
              <Wallet className="size-4 text-muted-foreground" />
              {unsoldKg > 0.01 ? (
                <span className="flex-1 text-sm text-muted-foreground">Payout run: sell every grade first so members are paid once for the whole lot · {kg(unsoldKg)} still unsold.</span>
              ) : (
                <span className="flex-1 text-sm text-muted-foreground">Every grade is sold. Prepare the payout run for committee approval.</span>
              )}
              {manager && unsoldKg <= 0.01 ? <PrepareRunDialog lotId={d.lot.id} lotCode={d.lot.code} saleValueUsd={d.sales.reduce((a, x) => a + x.kgClean * x.priceUsdPerKg, 0)} members={d.contributors.length} /> : null}
            </div>
          ) : null}
        </Panel>
      ) : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-3">
          <PlotMap plots={d.plots.map((p) => ({ id: p.id, code: p.code, lat: p.lat, lon: p.lon, polygon: p.polygon, status: p.geometryType === "none" ? "unchecked" : p.checkStatus }))} height={420} caption="contributing plots" />
          <MapLegend />
        </div>
        <Panel eyebrow="Contributors" title={`${d.contributors.length} farmers by kilograms`} flush>
          <ul className="max-h-[420px] divide-y overflow-y-auto">
            {d.contributors.map((c) => (
              <li key={c.farmerId} className="flex items-center gap-3 px-5 py-2.5">
                <span className="min-w-0 flex-1">
                  <Link href={`/coop/members/${c.farmerId}`} className="block truncate text-sm font-medium hover:underline">{c.name}</Link>
                  <span className="font-mono text-xs text-muted-foreground">{c.memberNo} · {c.deliveries} deliveries</span>
                </span>
                {!c.consent ? <Status tone="warn" plain>No consent</Status> : null}
                <span className="text-right text-sm tabular">
                  {kg(c.kg)}
                  <span className="block text-xs text-muted-foreground">{pct(c.kg / totalKg, 1)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}

function Node({ icon: Icon, title, sub, mono, muted }: { icon: React.ComponentType<{ className?: string }>; title: string; sub: string; mono?: boolean; muted?: boolean }) {
  return (
    <div className={cn("flex flex-1 items-center gap-3 rounded-xl border px-4 py-3", muted ? "border-dashed text-faint" : "bg-card")}>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-soft text-primary">
        <Icon className="size-4" />
      </span>
      <span className="min-w-0">
        <span className={cn("block truncate text-sm font-semibold", mono && "font-mono")}>{title}</span>
        <span className="block truncate text-[12.5px] text-muted-foreground">{sub}</span>
      </span>
    </div>
  );
}

function Edge({ label }: { label: string }) {
  return (
    <div className="flex shrink-0 items-center justify-center gap-1 text-[11.5px] font-medium text-faint lg:w-20 lg:flex-col">
      <span>{label}</span>
      <ArrowRight className="size-4 rotate-90 lg:rotate-0" aria-hidden />
    </div>
  );
}
