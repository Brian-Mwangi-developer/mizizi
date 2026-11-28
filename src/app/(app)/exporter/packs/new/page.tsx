import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { purchasedLots } from "@/lib/data/exporter";
import { requireOrg } from "@/lib/session";
import { PackBuilder } from "./pack-builder";

export const metadata: Metadata = { title: "New evidence pack" };
export const instant = false;

export default function Page({ searchParams }: PageProps<"/exporter/packs/new">) {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Body searchParams={searchParams} />
    </Suspense>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireOrg("exporter");
  const pre = String((await searchParams).sales ?? "").split(",").filter(Boolean);
  const lots = await purchasedLots(ctx.org.id);
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Reports & DDS packs" title="New evidence pack" description="One pack per shipment. Choose the lots, or the part of a lot, going into the container. Lots that aren't EUDR ready can't be signed until the cooperative fixes them." />
      <PackBuilder
        preselected={pre}
        lots={lots.map((l) => ({ saleId: l.sale.id, saleCode: l.sale.code, gradedCode: l.graded.code, coop: l.coop.name, kg: l.sale.kgClean, plots: l.plots, ready: l.readiness.ready, blocker: l.readiness.blockers[0] ?? null, packed: l.pack ? `${l.pack.code} v${l.pack.version}` : null }))}
      />
    </div>
  );
}
