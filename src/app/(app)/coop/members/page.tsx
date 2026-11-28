import type { Metadata } from "next";
import { Suspense } from "react";
import { Metric, PageHeader } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { factories, memberList, suggestMemberNo } from "@/lib/data/coop";
import { canManageLots } from "@/lib/roles";
import { requireOrg } from "@/lib/session";
import { MembersTable } from "./members-table";
import { AddFactoryDialog, AddMemberDialog } from "./setup-dialogs";

export const metadata: Metadata = { title: "Members" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Members />
    </Suspense>
  );
}

async function Members() {
  const ctx = await requireOrg("cooperative");
  const manager = canManageLots(ctx.role);
  const [rows, facs, nextNo] = await Promise.all([memberList(ctx.org.id), factories(ctx.org.id), suggestMemberNo(ctx.org.id, ctx.org.name)]);
  const plots = rows.reduce((a, r) => a + r.plots, 0);
  const unmapped = rows.reduce((a, r) => a + r.unmapped, 0);
  const consented = rows.filter((r) => r.consent).length;
  return (
    <div className="space-y-6">
      <PageHeader title="Members" description="Your member register, linked to plots and deliveries. Mizizi Trace references the county grower register; it never replaces it. Phone and ID numbers stay inside the cooperative."
        actions={
          manager ? (
            <div className="flex flex-wrap gap-2">
              <AddFactoryDialog />
              <AddMemberDialog factories={facs.map((f) => ({ id: f.id, name: f.name }))} suggestedNo={nextNo} />
            </div>
          ) : null
        }
      />
      {manager && !facs.length ? <p className="rounded-xl bg-info-soft px-4 py-3 text-sm text-info">◷ Start by adding the factory your members deliver to. Then register each member with their coffee plot.</p> : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Members" value={rows.length.toLocaleString("en-KE")} foot={`${rows.filter((r) => r.kg > 0).length} delivered this season`} />
        <Metric label="Plots" value={plots} foot={`${plots - unmapped} geolocated`} />
        <Metric label="Consent recorded" value={`${Math.round((consented / Math.max(rows.length, 1)) * 100)}%`} foot={`${rows.length - consented} still to sign`} tone={rows.length - consented ? "warn" : "ok"} />
        <Metric label="Plots to map" value={unmapped} foot="Blocks EU evidence for their lots" tone={unmapped ? "warn" : "ok"} />
      </div>
      <MembersTable rows={rows.map((r) => ({ ...r, consentAt: r.consentAt ? r.consentAt.toISOString() : null }))} />
    </div>
  );
}
