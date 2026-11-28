import { AlertTriangle, Check, X } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { FileCheck } from "@/components/app/file-check";
import { Id, Kv, Panel, Status } from "@/components/app/parts";
import { PublicShell } from "@/components/app/public-shell";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { evidencePack, organization } from "@/db/schema";
import { packByVerifyCode } from "@/lib/data/exporter";
import { dateTime, kg } from "@/lib/format";
import { loadPackData } from "@/lib/packs/load";
import { and, desc, eq } from "drizzle-orm";
import { cn } from "cn";

export const metadata: Metadata = { title: "Verify a document", robots: { index: false } };

export default function Page({ params }: PageProps<"/verify/[code]">) {
  return (
    <PublicShell>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Verify params={params} />
      </Suspense>
    </PublicShell>
  );
}

async function Verify({ params }: { params: Promise<{ code: string }> }) {
  await connection();
  const { code } = await params;
  const pack = await packByVerifyCode(decodeURIComponent(code));
  if (!pack || pack.status === "draft") return <Banner tone="err" title="Not verified" body={`No document issued through Mizizi Trace has the code ${decodeURIComponent(code)}. It may have been altered or copied. Don't accept it as evidence.`} />;
  const [issuer] = await db.select().from(organization).where(eq(organization.id, pack.orgId));
  const [latest] = await db.select().from(evidencePack).where(and(eq(evidencePack.code, pack.code), eq(evidencePack.orgId, pack.orgId))).orderBy(desc(evidencePack.version)).limit(1);
  const data = await loadPackData(db, pack.id, process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
  const current = pack.status === "generated";
  return (
    <div className="space-y-5">
      {current ? (
        <Banner tone="ok" title="Authentic and current" body={`This document was issued through Mizizi Trace by ${issuer.name} and is the latest version. Check any file you received against it below.`} />
      ) : (
        <Banner tone="warn" title="Superseded: don't rely on this copy" body={`You scanned version ${pack.version} of ${pack.code}. It was replaced by version ${latest.version}${latest.generatedAt ? ` on ${dateTime(latest.generatedAt)}` : ""}. Ask ${issuer.name} for the current version.`} />
      )}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Panel eyebrow="What this document says" title={`EUDR evidence pack ${pack.code} · version ${pack.version}`}>
          <Kv k="Issued by" v={`${issuer.name} · ${issuer.licenceType ?? "licensed dealer"}`} />
          <Kv k="Issued to" v={`${pack.operatorName}, ${pack.operatorCountry}`} />
          <Kv k="Product" v={`Green coffee · HS 0901 11 · ${kg(data.totals.kg)} · Kenya`} />
          <Kv k="Lots" v={<Id>{data.lots.map((l) => l.gradedCode).join(", ")}</Id>} />
          <Kv k="Plots" v={`${data.totals.plots} geolocated · ${data.totals.clear} of ${data.totals.plots} clear after 31 Dec 2020`} />
          <Kv k="Certificate" v={<Id>{pack.certificateNo}</Id>} />
          <Kv k="Signed" v={`${pack.signedByName} · ${dateTime(pack.generatedAt)}`} />
          <Kv k="DDS (filed by the operator)" v={pack.ddsRef ? <Id>{pack.ddsRef}</Id> : "Not reported yet"} />
        </Panel>
        <div className="space-y-4">
          <Panel eyebrow="Check a file you received" title="Byte-for-byte match">
            <FileCheck expectCode={pack.verifyCode ?? undefined} />
          </Panel>
          <Panel eyebrow="Versions" title={pack.code} flush>
            <ul className="divide-y text-sm">
              {(await db.select().from(evidencePack).where(and(eq(evidencePack.code, pack.code), eq(evidencePack.orgId, pack.orgId))).orderBy(desc(evidencePack.version))).map((v) => (
                <li key={v.id} className={cn("flex items-center justify-between px-5 py-2.5", v.id === pack.id && "bg-muted/60")}>
                  <span>Version {v.version}{v.id === pack.id ? " · scanned" : ""}</span>
                  {v.status === "generated" ? <Status tone="ok" plain>Current</Status> : v.status === "superseded" ? <Status tone="warn" plain>Superseded</Status> : <Status tone="neutral" plain>Draft</Status>}
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Farmer names, IDs and phone numbers are never shown here. The EU operator holds the full pack.</p>
    </div>
  );
}

function Banner({ tone, title, body }: { tone: "ok" | "warn" | "err"; title: string; body: string }) {
  const I = tone === "ok" ? Check : tone === "warn" ? AlertTriangle : X;
  return (
    <div className={cn("flex items-start gap-4 rounded-[14px] border p-5 sm:p-6", tone === "ok" ? "border-ok/30 bg-ok-soft" : tone === "warn" ? "border-warn/30 bg-warn-soft" : "border-destructive/30 bg-destructive/10")}>
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-full text-white", tone === "ok" ? "bg-ok" : tone === "warn" ? "bg-warn" : "bg-destructive")}>
        <I className="size-6" />
      </span>
      <div>
        <h1 className={cn("font-heading text-2xl font-bold tracking-[-0.03em]", tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : "text-destructive")}>{title}</h1>
        <p className="mt-1 max-w-2xl text-[15px] text-muted-foreground">{body}</p>
      </div>
    </div>
  );
}
