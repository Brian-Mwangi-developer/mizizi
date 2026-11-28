import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Panel } from "@/components/app/parts";
import { PurchasedTable } from "@/components/app/purchased-table";
import { PageSkeleton } from "@/components/app/skeletons";
import { purchasedLots } from "@/lib/data/exporter";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Purchased lots" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Lots />
    </Suspense>
  );
}

async function Lots() {
  const ctx = await requireOrg("exporter");
  const rows = await purchasedLots(ctx.org.id);
  return (
    <div className="space-y-6">
      <PageHeader title="Purchased lots" description="Lots appear here when a cooperative on Mizizi Trace records a sale to you, at the NCE or by direct sale. Part lots are traced pro-rata by kilograms." />
      <Panel flush>
        <PurchasedTable rows={rows} />
      </Panel>
    </div>
  );
}
