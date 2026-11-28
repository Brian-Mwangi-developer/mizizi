import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader, Panel, Status } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { smsLog } from "@/lib/data/coop";
import { dateTime } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "SMS outbox" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Sms />
    </Suspense>
  );
}

const KIND = { receipt: "Delivery receipt", statement: "Statement", payout: "Payout statement", sign_code: "Signing code" } as const;

async function Sms() {
  const ctx = await requireOrg("cooperative");
  const rows = await smsLog(ctx.org.id);
  return (
    <div className="space-y-6">
      <PageHeader title="SMS outbox" description="What members receive. Africa's Talking isn't connected in this build, so messages are kept here instead of being sent. Swahili first; members can reply SHIDA to raise a query." />
      <Panel flush>
        <ul className="divide-y">
          {rows.map((m) => (
            <li key={m.id} className="grid gap-2 px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)_auto] md:items-start">
              <div>
                <p className="font-mono text-[13px]">{m.to.slice(0, 7)}···{m.to.slice(-3)}</p>
                <p className="text-xs text-muted-foreground">{dateTime(m.at)}</p>
              </div>
              <p className="rounded-lg bg-muted px-3 py-2 font-mono text-[12.5px] leading-relaxed">{m.body}</p>
              <Status tone="neutral" plain>{KIND[m.kind]} · not sent (local)</Status>
            </li>
          ))}
          {!rows.length ? <li className="px-5 py-10 text-center text-sm text-muted-foreground">No messages yet. Record a delivery to send a receipt.</li> : null}
        </ul>
      </Panel>
    </div>
  );
}
