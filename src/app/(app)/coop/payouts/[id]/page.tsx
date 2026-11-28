import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Id, Kv, Metric, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { payoutDetail } from "@/lib/data/coop";
import { dateTime, day, kes, kesShort, kg, pct, usd } from "@/lib/format";
import { canApprovePayout } from "@/lib/roles";
import { requireOrg } from "@/lib/session";
import { PayoutActions } from "./payout-actions";

export const metadata: Metadata = { title: "Payout run" };
export const instant = false;

export default function Page({ params }: PageProps<"/coop/payouts/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Run params={params} />
    </Suspense>
  );
}

/** Days from the last sale to payment, or to now while the run is unpaid. */
function daysFromSale(lastSaleOn: string, paidAt: Date | null) {
  const end = paidAt ? paidAt.getTime() : Date.now();
  return Math.round((end - new Date(`${lastSaleOn}T00:00:00+03:00`).getTime()) / 86_400_000);
}

async function Run({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg("cooperative");
  const { id } = await params;
  const d = await payoutDetail(ctx.org.id, id);
  if (!d) notFound();
  const r = d.run;
  const sum = (k: "netKes" | "grossKes" | "deductionsKes" | "premiumKes" | "advanceKes") => d.lines.reduce((a, l) => a + l.l[k], 0);
  const saleUsd = d.sales.reduce((a, s) => a + s.s.kgClean * s.s.priceUsdPerKg, 0);
  const daysSince = daysFromSale(r.lastSaleOn, r.paidAt);
  const iApproved = d.approvals.some((a) => a.userId === ctx.user.id);
  const held = d.lines.filter((l) => l.l.mpesaStatus === "number_check").length;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Payout run · lot ${d.lotCode}`}
        title={r.status === "paid" ? `${r.code}: paid to ${d.lines.length} members` : `Pay ${d.lines.length} members for ${d.lotCode}`}
        description={`Pro-rata by delivered cherry. Needs ${r.approvalsNeeded} committee approvals, then sends by M-Pesa with an SMS statement to every member.`}
        actions={canApprovePayout(ctx.role) ? <PayoutActions runId={r.id} status={r.status} iApproved={iApproved} approvals={d.approvals.length} needed={r.approvalsNeeded} /> : null}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Net to members" value={kesShort(sum("netKes"))} />
        <Metric label="Farmer share of sale" value={pct(sum("netKes") / Math.max(sum("grossKes"), 1))} foot="Target 80% or more" tone="ok" />
        <Metric label="Premium passed on" value={kesShort(sum("premiumKes"))} foot={`${pct(r.premiumFarmerShare)} of the traceability premium`} />
        <Metric label={r.status === "paid" ? "Sale to payout" : "Days since sale"} value={daysSince} unit="days" foot="Target 14 days" tone={daysSince > 14 ? "warn" : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel title="Members in this run" flush>
          <TableWrap>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Member</TableHead>
                  <TableHead className="text-right">Cherry</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Deductions</TableHead>
                  <TableHead className="text-right">Premium</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                  <TableHead className="pr-5">M-Pesa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.lines.map(({ l, name, memberNo }) => (
                  <TableRow key={l.id}>
                    <TableCell className="pl-5">
                      <Link href={`/coop/members/${l.farmerId}`} className="font-medium hover:underline">{name}</Link>
                      <p className="font-mono text-xs text-muted-foreground">{memberNo}</p>
                    </TableCell>
                    <TableCell className="text-right tabular">{kg(l.kgCherry, 1)}</TableCell>
                    <TableCell className="text-right tabular">{kes(l.grossKes)}</TableCell>
                    <TableCell className="text-right tabular text-destructive">− {kes(l.deductionsKes + l.advanceKes)}</TableCell>
                    <TableCell className="text-right tabular text-ok">+ {kes(l.premiumKes)}</TableCell>
                    <TableCell className="text-right font-semibold tabular">{kes(l.netKes)}</TableCell>
                    <TableCell className="pr-5">{l.mpesaStatus === "sent" ? <Status tone="ok" plain><Id>{l.mpesaRef}</Id></Status> : l.mpesaStatus === "number_check" ? <Status tone="warn" plain>Number check</Status> : <Status tone="neutral" plain>Queued</Status>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableWrap>
        </Panel>
        <div className="space-y-4">
          <Panel eyebrow="How it's calculated" title={`Sale value ${usd(saleUsd)}`}>
            <Kv k={`Exchange rate`} v={`KES ${r.usdToKes}`} />
            <Kv k="Gross to members" v={kes(sum("grossKes"))} />
            <Kv k={`Milling & marketing (${pct(r.millingMarketingPct)})`} v={`− ${kes(sum("grossKes") * r.millingMarketingPct)}`} />
            <Kv k={`Co-op levy (${pct(r.levyPct)})`} v={`− ${kes(sum("grossKes") * r.levyPct)}`} />
            <Kv k="Input advances repaid" v={`− ${kes(sum("advanceKes"))}`} />
            <Kv k={`Premium (${usd(r.premiumUsdPerKg)}/kg × ${pct(r.premiumFarmerShare)})`} v={`+ ${kes(sum("premiumKes"))}`} />
            <Kv k="Net to members" v={<span className="font-bold">{kes(sum("netKes"))}</span>} />
            <ul className="mt-3 space-y-1 text-[13px] text-muted-foreground">
              {d.sales.map((s) => (
                <li key={s.s.id}>
                  <Id>{s.s.code}</Id> · {s.grade} · {kg(s.s.kgClean)} at {usd(s.s.priceUsdPerKg)} · {day(s.s.soldOn)}
                </li>
              ))}
            </ul>
          </Panel>
          <Panel eyebrow="Committee" title={`${d.approvals.length} of ${r.approvalsNeeded} approvals`}>
            <ul className="space-y-2.5">
              {d.approvals.map((a) => (
                <li key={a.userId} className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium">{a.name}</span>
                  <Status tone="ok" plain>{dateTime(a.a.approvedAt)}</Status>
                </li>
              ))}
              {Array.from({ length: Math.max(0, r.approvalsNeeded - d.approvals.length) }, (_, i) => (
                <li key={i} className="flex items-center justify-between text-sm text-muted-foreground">
                  <span>Committee member</span>
                  <Status tone="neutral" plain>Waiting</Status>
                </li>
              ))}
            </ul>
            {held ? <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">▲ {held} member{held === 1 ? "'s" : "s'"} M-Pesa number needs checking. They&apos;re held back when the run is sent.</p> : null}
          </Panel>
        </div>
      </div>
    </div>
  );
}
