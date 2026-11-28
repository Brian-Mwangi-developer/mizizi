import { CalendarClock, FileCheck2, Globe, Plus, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Metric, PageHeader, Panel } from "@/components/app/parts";
import { PurchasedTable } from "@/components/app/purchased-table";
import { PageSkeleton } from "@/components/app/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { packList, purchasedLots } from "@/lib/data/exporter";
import { num } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "EUDR readiness" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const ctx = await requireOrg("exporter");
  const [lots, packs] = await Promise.all([purchasedLots(ctx.org.id), packList(ctx.org.id)]);
  const totalKg = lots.reduce((a, l) => a + l.sale.kgClean, 0);
  const readyKg = lots.filter((l) => l.readiness.ready).reduce((a, l) => a + l.sale.kgClean, 0);
  const blocked = lots.filter((l) => !l.readiness.ready);
  const issued = packs.filter((p) => p.pack.status === "generated");
  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-xl bg-info-soft px-4 py-3 text-sm text-info">
        <CalendarClock className="mt-0.5 size-4 shrink-0" />
        <p>EUDR applies to large and medium operators and traders from 30 Dec 2026 (verify against official EU sources). Shipments arriving after that date need complete evidence.</p>
      </div>
      <PageHeader
        eyebrow={`${ctx.org.name} · licensed exporter`}
        title="EUDR readiness"
        description="Every coffee lot you bought, and whether its evidence is complete enough for your EU buyer's Due Diligence Statement."
        actions={
          <>
            <Link href="/exporter/trace" className={buttonVariants({ variant: "outline", className: "h-10 px-4" })}>
              <Search /> Trace a lot
            </Link>
            <Link href="/exporter/packs/new" className={buttonVariants({ className: "h-10 px-4" })}>
              <Plus /> New evidence pack
            </Link>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Lots bought" value={lots.length} icon={FileCheck2} foot={`${num(totalKg)} kg clean coffee`} />
        <Metric label="Evidence complete" value={`${Math.round((readyKg / Math.max(totalKg, 1)) * 100)}%`} icon={ShieldCheck} foot="of purchased kilograms" tone="ok" />
        <Metric label="Blocked" value={blocked.length} icon={TriangleAlert} foot={blocked[0]?.readiness.blockers[0] ?? "Nothing blocked"} tone={blocked.length ? "err" : "ok"} />
        <Metric label="Packs issued" value={issued.length} icon={Globe} foot={`${issued.reduce((a, p) => a + p.downloads, 0)} downloads by EU operators`} />
      </div>
      <Panel title="Purchased lots" action={<Link href="/exporter/lots" className="text-sm font-medium text-primary hover:underline">All lots</Link>} flush>
        <PurchasedTable rows={lots.slice(0, 8)} />
      </Panel>
    </div>
  );
}
