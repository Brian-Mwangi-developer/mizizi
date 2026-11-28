import { ArrowRight, Boxes, Clock, Factory, Map as MapIcon, Plus, Scale, ShieldCheck, TriangleAlert, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EvidenceStatus, MassStatus, StageStatus } from "@/components/app/lot-bits";
import { Id, Metric, PageHeader, Panel, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { coopOverview } from "@/lib/data/coop";
import { kesShort, kg, num, pct } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Overview" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview />
    </Suspense>
  );
}

const greeting = () => {
  const h = (new Date().getUTCHours() + 3) % 24;
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

async function Overview() {
  const ctx = await requireOrg("cooperative");
  const o = await coopOverview(ctx.org.id);
  const gaps = o.lots.filter((l) => l.parchmentKg != null && !l.mass.ok);
  const awaitingOutturn = o.lots.filter((l) => l.status === "at_mill" && !l.hasOutturn);
  const actions = [
    ...o.waiting.map((w) => ({ icon: Wallet, tone: "warn", t: `Payout run ${w.run.code} waiting for approval`, d: `${w.approvals} of ${w.run.approvalsNeeded} committee approvals · ${kesShort(w.net)}`, href: `/coop/payouts/${w.run.id}` })),
    ...gaps.map((l) => ({ icon: TriangleAlert, tone: "err", t: `Mass balance gap on ${l.code}`, d: l.mass.detail, href: `/coop/lots/${l.id}` })),
    ...awaitingOutturn.map((l) => ({ icon: Factory, tone: "info", t: `Outturn not entered for ${l.code}`, d: `Sent to the dry mill · ${kg(l.parchmentKg)} parchment`, href: `/coop/lots/${l.id}` })),
    ...(o.plots.unmapped ? [{ icon: MapIcon, tone: "warn", t: `${o.plots.unmapped} plots need mapping`, d: "Lots with these plots can't go into an EU evidence pack", href: "/coop/plots" }] : []),
  ] as const;
  const max = Math.max(...o.monthly.map((m) => m.kg), 1);
  const active = o.lots.filter((l) => l.status !== "sold").concat(o.lots.filter((l) => l.status === "sold")).slice(0, 6);
  const firstName = ctx.user.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${ctx.org.name} · 2026 season`}
        title={`${greeting()}, ${firstName}`}
        description={actions.length ? `${actions.length} thing${actions.length === 1 ? "" : "s"} need${actions.length === 1 ? "s" : ""} you today. Cherry is still coming in at every factory.` : "Everything is reconciled. Cherry is still coming in."}
        actions={
          <Link href="/coop/deliveries/new" className={buttonVariants({ className: "h-10 px-4" })}>
            <Plus /> Record delivery
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Cherry received" value={num(o.season.kg)} unit="kg" icon={Scale} foot={`+${num(o.week.kg)} kg in the last 7 days`} tone="ok" />
        <Metric label="Members linked to lots" value={pct(o.linked.withDeliveries ? o.linked.linked / o.linked.withDeliveries : 0)} icon={Boxes} foot={`${o.linked.linked} of ${o.linked.withDeliveries} delivering members`} />
        <Metric label="Plots EUDR ready" value={`${num(o.plots.ready)} / ${num(o.plots.total)}`} icon={ShieldCheck} foot={`${o.plots.unmapped} unmapped · ${o.plots.recheck} to re-check`} tone={o.plots.unmapped ? "warn" : "ok"} />
        <Metric label="Sale to payout" value={o.avgDays ?? "–"} unit="days" icon={Clock} foot="Average over paid runs · target 14" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Panel eyebrow="Intake" title="Cherry by month">
          <div className="flex h-52 items-end gap-3 sm:gap-5" role="img" aria-label="Cherry received by month">
            {o.monthly.map((m, i) => (
              <div key={m.month} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                <span className="text-xs font-medium tabular text-muted-foreground">{num(m.kg / 1000, 1)}t</span>
                <div className={i === o.monthly.length - 1 ? "w-full rounded-md bg-primary" : "w-full rounded-md bg-chart-3"} style={{ height: `${Math.max(4, (m.kg / max) * 100)}%` }} />
                <span className="text-xs text-muted-foreground">{m.month}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel eyebrow="Needs action" title={actions.length ? `${actions.length} item${actions.length === 1 ? "" : "s"}` : "Nothing waiting"} flush>
          <ul className="divide-y">
            {actions.map((a) => (
              <li key={a.t}>
                <Link href={a.href} className="flex items-start gap-3 px-5 py-3.5 hover:bg-muted/60">
                  <span className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${a.tone === "err" ? "bg-destructive/10 text-destructive" : a.tone === "warn" ? "bg-warn-soft text-warn" : "bg-info-soft text-info"}`}>
                    <a.icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{a.t}</span>
                    <span className="block text-[12.5px] text-muted-foreground">{a.d}</span>
                  </span>
                  <ArrowRight className="mt-1.5 size-4 text-faint" />
                </Link>
              </li>
            ))}
            {!actions.length ? <li className="px-5 py-8 text-center text-sm text-muted-foreground">✓ All lots reconciled and payouts approved.</li> : null}
          </ul>
        </Panel>
      </div>
      <Panel title="Lots" action={<Link href="/coop/lots" className="text-sm font-medium text-primary hover:underline">All lots</Link>} flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Lot</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Factory</TableHead>
                <TableHead className="text-right">Farmers</TableHead>
                <TableHead className="text-right">Cherry</TableHead>
                <TableHead>Mass balance</TableHead>
                <TableHead className="pr-5">Evidence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {active.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="pl-5">
                    <Link href={`/coop/lots/${l.id}`} className="font-semibold hover:underline">
                      <Id>{l.code}</Id>
                    </Link>
                  </TableCell>
                  <TableCell><StageStatus status={l.status} /></TableCell>
                  <TableCell className="text-muted-foreground">{l.factoryName}</TableCell>
                  <TableCell className="text-right tabular">{l.farmers}</TableCell>
                  <TableCell className="text-right tabular">{kg(l.cherryKg)}</TableCell>
                  <TableCell><MassStatus lot={l} /></TableCell>
                  <TableCell className="pr-5"><EvidenceStatus lot={l} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
