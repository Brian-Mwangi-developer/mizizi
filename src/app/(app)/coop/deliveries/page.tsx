import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Id, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { recentDeliveries, unpooled } from "@/lib/data/coop";
import { dateTime, kg, shortDate } from "@/lib/format";
import { canManageLots } from "@/lib/roles";
import { requireOrg } from "@/lib/session";
import { CorrectButton, PoolButton } from "./delivery-actions";

export const metadata: Metadata = { title: "Deliveries" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Deliveries />
    </Suspense>
  );
}

const quality = { ripe: "Ripe", some_green: "Some green", over_ripe: "Over-ripe", rejected: "Rejected" } as const;

async function Deliveries() {
  const ctx = await requireOrg("cooperative");
  const [rows, open] = await Promise.all([recentDeliveries(ctx.org.id, 80), unpooled(ctx.org.id)]);
  const manager = canManageLots(ctx.role);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Deliveries"
        description="Every weigh-in is the atomic record: member, plot, kilograms, time and clerk. Saved deliveries are never edited; a correction is a new entry that points at the original."
        actions={
          <Link href="/coop/deliveries/new" className={buttonVariants({ className: "h-10 px-4" })}>
            <Plus /> Record delivery
          </Link>
        }
      />
      {open.length ? (
        <Panel eyebrow="At the factory" title="Not yet pooled into a lot" flush>
          <ul className="divide-y">
            {open.map((o) => (
              <li key={o.factoryId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <p className="font-medium">{o.factory}</p>
                  <p className="text-[13px] text-muted-foreground">
                    {o.n} deliveries · {kg(o.kg)} cherry · {shortDate(o.from)} to {shortDate(o.to)}
                  </p>
                </div>
                {manager ? <PoolButton factoryId={o.factoryId} factory={o.factory} count={o.n} /> : <Status tone="neutral">Waiting for the manager</Status>}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      <Panel title="Latest deliveries" flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Receipt</TableHead>
                <TableHead>When</TableHead>
                <TableHead>Member</TableHead>
                <TableHead>Plot</TableHead>
                <TableHead className="text-right">Cherry</TableHead>
                <TableHead>Quality</TableHead>
                <TableHead>Lot</TableHead>
                <TableHead className="pr-5 text-right">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ d, farmerName, memberNo, plotCode, factory, lotCode, clerk }) => (
                <TableRow key={d.id} className={d.correctsId ? "bg-warn-soft/40" : undefined}>
                  <TableCell className="pl-5">
                    <Id>{d.receiptNo}</Id>
                    {d.correctsId ? <p className="max-w-56 truncate text-xs text-warn" title={d.note ?? ""}>Correction · {d.note}</p> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {dateTime(d.deliveredAt)}
                    <p className="text-xs">{factory}{clerk ? ` · ${clerk}` : ""}</p>
                  </TableCell>
                  <TableCell>
                    <span className="font-medium">{farmerName}</span>
                    <p className="font-mono text-xs text-muted-foreground">{memberNo}</p>
                  </TableCell>
                  <TableCell><Id className="text-muted-foreground">{plotCode}</Id></TableCell>
                  <TableCell className={`text-right font-medium tabular ${d.kgCherry < 0 ? "text-warn" : ""}`}>{d.kgCherry > 0 ? kg(d.kgCherry, 1) : `${d.kgCherry.toFixed(1)} kg`}</TableCell>
                  <TableCell className="text-muted-foreground">{quality[d.quality]}</TableCell>
                  <TableCell>{lotCode ? <Id>{lotCode}</Id> : <Status tone="neutral" plain>At factory</Status>}</TableCell>
                  <TableCell className="pr-5 text-right">{manager && !d.correctsId ? <CorrectButton deliveryId={d.id} receiptNo={d.receiptNo} kgCherry={d.kgCherry} /> : null}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
