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

const KIND = { receipt: "Delivery receipt", statement: "Statement", payout: "Payout statement", sign_code: "Signing code", test: "Test message" } as const;

type Row = Awaited<ReturnType<typeof smsLog>>[number];

/** Status as the SMS server recorded it, with the reason when a message didn't go out. */
function SmsStatus({ m }: { m: Row }) {
  const label = KIND[m.kind];
  switch (m.status) {
    case "delivered":
      return <Status tone="ok" plain>{label} · delivered</Status>;
    case "sent":
      return <Status tone="ok" plain>{label} · sent{m.cost ? ` · ${m.cost}` : ""}</Status>;
    case "sending":
      return <Status tone="info" plain>{label} · sending</Status>;
    case "queued":
      return <Status tone="neutral" plain>{label} · queued{m.error ? `, ${m.error.toLowerCase()}` : ""}</Status>;
    case "failed":
      return <Status tone="err" plain className="whitespace-normal">{label} · failed: {m.error}</Status>;
    default:
      return <Status tone="neutral" plain className="whitespace-normal">{label} · not sent: {m.error ?? "skipped"}</Status>;
  }
}

async function Sms() {
  const ctx = await requireOrg("cooperative");
  const rows = await smsLog(ctx.org.id);
  return (
    <div className="space-y-6">
      <PageHeader title="SMS outbox" description="What members receive. Messages are queued here and sent by the Mizizi Trace server through Africa's Talking; each one shows whether it went out. Swahili first; members can reply SHIDA to raise a query." />
      <Panel flush>
        <ul className="divide-y">
          {rows.map((m) => (
            <li key={m.id} className="grid gap-2 px-5 py-4 md:grid-cols-[200px_minmax(0,1fr)_auto] md:items-start">
              <div>
                <p className="font-mono text-[13px]">{m.to.slice(0, 7)}···{m.to.slice(-3)}</p>
                <p className="text-xs text-muted-foreground">{dateTime(m.at)}</p>
              </div>
              <p className="rounded-lg bg-muted px-3 py-2 font-mono text-[12.5px] leading-relaxed">{m.body}</p>
              <div className="md:max-w-[260px] md:text-right"><SmsStatus m={m} /></div>
            </li>
          ))}
          {!rows.length ? <li className="px-5 py-10 text-center text-sm text-muted-foreground">No messages yet. Record a delivery to send a receipt.</li> : null}
        </ul>
      </Panel>
    </div>
  );
}
