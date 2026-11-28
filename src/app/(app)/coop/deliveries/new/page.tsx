import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { requireOrg } from "@/lib/session";
import { RecordForm } from "./record-form";

export const metadata: Metadata = { title: "Record delivery" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Body />
    </Suspense>
  );
}

async function Body() {
  await requireOrg("cooperative");
  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Deliveries" title="Record delivery" description="Find the member, pick the plot the cherry came from, enter the weight. The member gets an SMS receipt straight away, in Kiswahili." />
      <RecordForm />
    </div>
  );
}
