import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Id, Metric, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { payoutRuns } from "@/lib/data/coop";
import { date, day, kes, kesShort } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Payouts" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Payouts />
    </Suspense>
  );
}

async function Payouts() {
  const ctx = await requireOrg("cooperative");
  const runs = await payoutRuns(ctx.org.id);
  const paid = runs.filter((r) => r.run.status === "paid");
  const days = paid.map((r) => Math.round((r.run.paidAt!.getTime() - new Date(`${r.run.lastSaleOn}T00:00:00+03:00`).getTime()) / 86_400_000));
  const premium = runs.reduce((a, r) => a + r.premium, 0);
  return (
    <div className="space-y-6">
      <PageHeader title="Payouts" description="Members are paid pro-rata by the cherry they delivered into each lot. Every deduction and the farmers' share of the traceability premium are shown line by line, and each member gets an SMS statement." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Paid to members" value={kesShort(paid.reduce((a, r) => a + r.net, 0))} foot={`${paid.length} run${paid.length === 1 ? "" : "s"}`} />
        <Metric label="Sale to payout" value={days.length ? Math.round(days.reduce((a, b) => a + b, 0) / days.length) : "–"} unit="days" foot="Target 14 days" />
        <Metric label="Farmer share of sale" value={runs.length ? `${Math.round((runs.reduce((a, r) => a + r.net, 0) / Math.max(runs.reduce((a, r) => a + r.gross, 0), 1)) * 100)}%` : "–"} foot="Net to members ÷ gross value" />
        <Metric label="Premium passed on" value={kesShort(premium)} foot="Traceability premium, farmers' share" tone="ok" />
      </div>
      <Panel flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Run</TableHead>
                <TableHead>Lot</TableHead>
                <TableHead className="text-right">Members</TableHead>
                <TableHead className="text-right">Net to members</TableHead>
                <TableHead>Approvals</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="pr-5">Last sale</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((r) => (
                <TableRow key={r.run.id}>
                  <TableCell className="pl-5">
                    <Link href={`/coop/payouts/${r.run.id}`} className="font-semibold text-primary hover:underline"><Id>{r.run.code}</Id></Link>
                  </TableCell>
                  <TableCell><Id>{r.lotCode}</Id></TableCell>
                  <TableCell className="text-right tabular">{r.lines}</TableCell>
                  <TableCell className="text-right font-medium tabular">{kes(r.net)}</TableCell>
                  <TableCell className="tabular">{r.approvals} of {r.run.approvalsNeeded}</TableCell>
                  <TableCell>{r.run.status === "paid" ? <Status tone="ok">Paid {date(r.run.paidAt)}</Status> : r.run.status === "approved" ? <Status tone="info">Approved, ready to send</Status> : <Status tone="warn">Waiting for approval</Status>}</TableCell>
                  <TableCell className="pr-5 text-muted-foreground">{day(r.run.lastSaleOn)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
