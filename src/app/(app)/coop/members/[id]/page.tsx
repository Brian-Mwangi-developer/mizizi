import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Id, Kv, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { PlotMap } from "@/components/app/plot-map";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { memberDetail } from "@/lib/data/coop";
import { date, dateTime, day, kes, kg } from "@/lib/format";
import { canManageLots } from "@/lib/roles";
import { requireOrg } from "@/lib/session";
import { PlotEditButton } from "../../plots/plot-edit";
import { AddPlotDialog } from "../setup-dialogs";
import { ConsentSwitch } from "./consent-switch";

export const metadata: Metadata = { title: "Member" };
export const instant = false;

export default function Page({ params }: PageProps<"/coop/members/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Member params={params} />
    </Suspense>
  );
}

async function Member({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg("cooperative");
  const { id } = await params;
  const m = await memberDetail(ctx.org.id, id);
  if (!m) notFound();
  const f = m.farmer;
  const season = m.deliveries.reduce((a, d) => a + d.d.kgCherry, 0);
  const manager = canManageLots(ctx.role);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={`Member · ${m.factory}`} title={f.name} description={<><Id>{f.memberNo}</Id> · {f.phone.slice(0, 7)}···{f.phone.slice(-3)} · member does not use the app; statements go by SMS.</>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Panel eyebrow="Consent" title="Plot data sharing">
          <ConsentSwitch farmerId={f.id} initial={f.consentPlotSharing} disabled={!manager} />
          <p className="mt-3 text-[13px] text-muted-foreground">{f.consentAt ? `Last recorded ${date(f.consentAt)}.` : "Not recorded yet."} Only plot codes, geometry and kilograms are shared with buyers, never ID or phone numbers.</p>
        </Panel>
        <Panel eyebrow="This season" title={kg(season)}>
          <Kv k="Deliveries shown" v={m.deliveries.length} />
          <Kv k="Plots" v={m.plots.length} />
          <Kv k="Payouts" v={m.payouts.length} />
        </Panel>
        <Panel eyebrow="Latest statement" title={m.payouts[0] ? kes(m.payouts[0].l.netKes) : "No payout yet"}>
          {m.payouts[0] ? (
            <>
              <Kv k="Lot" v={<Id>{m.payouts[0].lotCode}</Id>} />
              <Kv k="Gross" v={kes(m.payouts[0].l.grossKes)} />
              <Kv k="Deductions" v={`− ${kes(m.payouts[0].l.deductionsKes + m.payouts[0].l.advanceKes)}`} />
              <Kv k="Premium (farmer share)" v={`+ ${kes(m.payouts[0].l.premiumKes)}`} />
              <Kv k="M-Pesa" v={m.payouts[0].l.mpesaRef ? <Id>{m.payouts[0].l.mpesaRef}</Id> : <Status tone="neutral" plain>{m.payouts[0].run.status === "awaiting_approval" ? "Awaiting approval" : "Queued"}</Status>} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">Payouts appear after the lot is sold and the committee approves the run.</p>
          )}
        </Panel>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <PlotMap plots={m.plots.map((p) => ({ id: p.id, code: p.code, lat: p.lat, lon: p.lon, polygon: p.polygon, status: p.geometryType === "none" ? "unchecked" : p.checkStatus, highlight: true }))} height={300} caption="plots" />
        <Panel title="Plots" action={manager ? <AddPlotDialog farmerId={f.id} /> : null} flush>
          <ul className="divide-y">
            {m.plots.map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <span className="flex-1">
                  <Id className="font-semibold">{p.code}</Id>
                  <span className="block text-[13px] text-muted-foreground">{p.name} · {p.areaHa} ha · {p.geometryType === "none" ? "no location" : p.geometryType}</span>
                </span>
                {p.geometryType === "none" ? <Status tone="err">Not mapped</Status> : p.checkStatus === "clear" ? <Status tone="ok">Clear</Status> : p.checkStatus === "unchecked" ? <Status tone="neutral">Not checked</Status> : p.checkStatus === "flagged" ? <Status tone="err">Flagged</Status> : <Status tone="warn">Re-check</Status>}
                {manager ? <PlotEditButton plot={{ id: p.id, code: p.code, lat: p.lat, lon: p.lon, areaHa: p.areaHa, geometryType: p.geometryType, polygon: p.polygon, checkStatus: p.checkStatus }} satellite={p.checkEvidence} satelliteReady={!!process.env.WHISP_API_KEY} /> : null}
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <Panel title="Deliveries" flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Receipt</TableHead>
                <TableHead>When</TableHead>
                <TableHead>Plot</TableHead>
                <TableHead className="text-right">Cherry</TableHead>
                <TableHead className="pr-5">Lot</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {m.deliveries.map(({ d, plotCode, lotCode }) => (
                <TableRow key={d.id}>
                  <TableCell className="pl-5"><Id>{d.receiptNo}</Id></TableCell>
                  <TableCell className="text-muted-foreground">{dateTime(d.deliveredAt)}</TableCell>
                  <TableCell><Id className="text-muted-foreground">{plotCode}</Id></TableCell>
                  <TableCell className="text-right tabular">{kg(d.kgCherry, 1)}</TableCell>
                  <TableCell className="pr-5">{lotCode ? <Id>{lotCode}</Id> : <Status tone="neutral" plain>At factory</Status>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
      {m.payouts.length ? (
        <Panel title="Payout history" flush>
          <TableWrap>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Run</TableHead>
                  <TableHead>Lot</TableHead>
                  <TableHead className="text-right">Cherry</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                  <TableHead className="pr-5">Paid</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {m.payouts.map((p) => (
                  <TableRow key={p.l.id}>
                    <TableCell className="pl-5"><Id>{p.run.code}</Id></TableCell>
                    <TableCell><Id>{p.lotCode}</Id></TableCell>
                    <TableCell className="text-right tabular">{kg(p.l.kgCherry, 1)}</TableCell>
                    <TableCell className="text-right font-medium tabular">{kes(p.l.netKes)}</TableCell>
                    <TableCell className="pr-5 text-muted-foreground">{p.run.paidAt ? date(p.run.paidAt) : `Sale ${day(p.run.lastSaleOn)}`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
      ) : null}
    </div>
  );
}
