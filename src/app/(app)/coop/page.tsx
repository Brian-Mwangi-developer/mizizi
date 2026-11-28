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
import { canApprovePayout, canManageLots, canRecordDelivery } from "@/lib/roles";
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
  const manager = canManageLots(ctx.role);
  const approver = canApprovePayout(ctx.role);
  const recorder = canRecordDelivery(ctx.role);
  const unpooledLots = o.lots.filter((l) => l.status === "drying" && l.parchmentKg == null);
  // Only list what this person can act on: a clerk doesn't see payout approvals, a committee member doesn't see outturns.
  const actions = [
    ...(approver ? o.waiting : []).map((w) => ({ icon: Wallet, tone: "warn", t: `Payout run ${w.run.code} waiting for approval`, d: `${w.approvals} of ${w.run.approvalsNeeded} committee approvals · ${kesShort(w.net)}`, href: `/coop/payouts/${w.run.id}` })),
    ...(manager ? gaps : []).map((l) => ({ icon: TriangleAlert, tone: "err", t: `Mass balance gap on ${l.code}`, d: l.mass.detail, href: `/coop/lots/${l.id}` })),
    ...(manager ? awaitingOutturn : []).map((l) => ({ icon: Factory, tone: "info", t: `Outturn not entered for ${l.code}`, d: `Sent to the dry mill · ${kg(l.parchmentKg)} parchment`, href: `/coop/lots/${l.id}` })),
    ...(manager ? unpooledLots : []).map((l) => ({ icon: Scale, tone: "info", t: `Weigh the parchment for ${l.code}`, d: `${kg(l.cherryKg)} cherry pooled · drying`, href: `/coop/lots/${l.id}` })),
    ...(manager && o.plots.unmapped ? [{ icon: MapIcon, tone: "warn", t: `${o.plots.unmapped} ${o.plots.unmapped === 1 ? "plot needs" : "plots need"} mapping`, d: "Lots with these plots can't go into an EU evidence pack", href: "/coop/plots" }] : []),
  ] as const;
  const steps = [
    { done: o.setup.factories > 0, t: "Add the factory your members deliver to", d: "Its cherry to parchment ratio drives every mass balance check.", href: "/coop/members", can: manager, waitsFor: null },
    { done: o.setup.members > 0, t: "Register members and their coffee plots", d: "Record consent and a GPS point taken in the coffee.", href: "/coop/members", can: manager, waitsFor: o.setup.factories > 0 ? null : "After step 1" },
    { done: o.season.n > 0, t: "Record the first delivery", d: "Each delivery sends the member an SMS receipt.", href: "/coop/deliveries/new", can: recorder, waitsFor: o.setup.members > 0 ? null : "After step 2" },
  ];
  const settingUp = steps.some((x) => !x.done);
  const max = Math.max(...o.monthly.map((m) => m.kg), 1);
  const active = o.lots.filter((l) => l.status !== "sold").concat(o.lots.filter((l) => l.status === "sold")).slice(0, 6);
  const firstName = ctx.user.name.split(" ")[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${ctx.org.name} · 2026 season`}
        title={`${greeting()}, ${firstName}`}
        description={
          settingUp
            ? `Finish setting up ${ctx.org.name}: ${steps.filter((x) => x.done).length} of ${steps.length} steps done.`
            : actions.length
              ? `${actions.length} thing${actions.length === 1 ? "" : "s"} need${actions.length === 1 ? "s" : ""} you today.`
              : manager
                ? "Every lot is reconciled and nothing is waiting on you."
                : "Nothing is waiting on you right now."
        }
        actions={
          recorder && o.setup.members > 0 ? (
            <Link href="/coop/deliveries/new" className={buttonVariants({ className: "h-10 px-4" })}>
              <Plus /> Record delivery
            </Link>
          ) : null
        }
      />
      {settingUp ? (
        <Panel eyebrow="Getting started" title="Set up your cooperative" flush>
          <ol className="divide-y">
            {steps.map((x, i) => (
              <li key={x.t} className="flex items-start gap-3 px-5 py-3.5">
                <span className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-[12px] font-bold ${x.done ? "bg-primary text-primary-foreground" : "border text-muted-foreground"}`} aria-hidden>
                  {x.done ? "✓" : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{x.t}{x.done ? <span className="sr-only"> (done)</span> : null}</span>
                  <span className="block text-[12.5px] text-muted-foreground">{x.d}</span>
                </span>
                {!x.done && x.can && x.waitsFor ? (
                  <span className="text-xs text-muted-foreground">{x.waitsFor}</span>
                ) : !x.done && x.can ? (
                  <Link href={x.href} className={buttonVariants({ size: "sm", variant: "outline", className: "h-8" })}>
                    {i === 2 ? "Record" : "Open"} <ArrowRight />
                  </Link>
                ) : !x.done ? (
                  <span className="text-xs text-muted-foreground">Your admin does this</span>
                ) : null}
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Cherry received" value={num(o.season.kg)} unit="kg" icon={Scale} foot={`+${num(o.week.kg)} kg in the last 7 days`} tone="ok" />
        <Metric label="Members linked to lots" value={pct(o.linked.withDeliveries ? o.linked.linked / o.linked.withDeliveries : 0)} icon={Boxes} foot={`${o.linked.linked} of ${o.linked.withDeliveries} delivering members`} />
        <Metric label="Plots EUDR ready" value={`${num(o.plots.ready)} / ${num(o.plots.total)}`} icon={ShieldCheck} foot={`${o.plots.unmapped} unmapped · ${o.plots.recheck} to re-check`} tone={o.plots.unmapped ? "warn" : "ok"} />
        <Metric label="Sale to payout" value={o.avgDays ?? "–"} unit="days" icon={Clock} foot="Average over paid runs · target 14" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <Panel eyebrow="Intake" title="Cherry by month">
          <div className="flex h-52 items-end gap-3 sm:gap-5" role="img" aria-label="Cherry received by month">
            {!o.monthly.length ? <p className="m-auto self-center text-sm text-muted-foreground">Cherry received appears here by month.</p> : null}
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
            {!actions.length ? <li className="px-5 py-8 text-center text-sm text-muted-foreground">{settingUp ? "Actions appear here once cherry starts coming in." : manager ? "✓ All lots reconciled and payouts approved." : "✓ Nothing for your role right now."}</li> : null}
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
              {!active.length ? (
                <TableRow>
                  <TableCell colSpan={7} className="py-8 text-center text-sm text-muted-foreground">No lots yet. Deliveries are pooled into a parchment lot from the Deliveries page.</TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
