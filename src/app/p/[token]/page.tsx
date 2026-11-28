import { Download, FileText, Lock, Map as MapIcon, QrCode, Table2 } from "lucide-react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Id, Metric, PageHeader, Panel, Status } from "@/components/app/parts";
import { PlotMap } from "@/components/app/plot-map";
import { PublicShell } from "@/components/app/public-shell";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { db } from "@/db";
import { organization } from "@/db/schema";
import { packByShareToken } from "@/lib/data/exporter";
import { day, kg } from "@/lib/format";
import { PACK_FILES } from "@/lib/packs/generate";
import { loadPackData } from "@/lib/packs/load";
import { eq } from "drizzle-orm";
import { DdsForm } from "./dds-form";

export const metadata: Metadata = { title: "EUDR evidence pack", robots: { index: false } };

export default function Page({ params }: PageProps<"/p/[token]">) {
  return (
    <Suspense fallback={<PublicShell label="Evidence pack"><Skeleton className="h-96 w-full" /></PublicShell>}>
      <Shared params={params} />
    </Suspense>
  );
}

const ICON: Record<string, React.ComponentType<{ className?: string }>> = { "batch_labels.pdf": QrCode, "batch_qr.png": QrCode, "plots.geojson": MapIcon, "suppliers.csv": Table2, "mass_balance.csv": Table2, "manifest.json": Lock };

async function Shared({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  const pack = await packByShareToken(token);
  if (!pack || pack.status !== "generated")
    return (
      <PublicShell label="Evidence pack">
        <PageHeader title="This link is no longer valid" description="The pack was replaced by a newer version, or the link is wrong. Ask the exporter for a new link." />
      </PublicShell>
    );
  const [issuer] = await db.select().from(organization).where(eq(organization.id, pack.orgId));
  const d = await loadPackData(db, pack.id, process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
  return (
    <PublicShell label="Evidence pack" right={<Status tone="ok">Shared by {issuer.name}</Status>}>
      <div className="space-y-6">
        <PageHeader
          eyebrow={`EUDR evidence pack · ${pack.code} v${pack.version}`}
          title={`Green coffee · ${kg(d.totals.kg)} · ${d.lots.length} lot${d.lots.length === 1 ? "" : "s"} · Kenya`}
          description={`Prepared for ${pack.operatorName} for its Due Diligence Statement. Kenya was listed as low risk when generated; the data below supports simplified due diligence (verify against current EU sources).`}
          actions={<a href={`/api/share/${token}/zip`} className={buttonVariants({ className: "h-10 px-4" })}><Download /> Download all (.zip)</a>}
        />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Metric label="Plots" value={d.totals.plots} foot={`${d.totals.points} points · ${d.totals.polygons} polygons`} />
          <Metric label="Production" value={day(d.totals.productionFrom).replace(/ \d{4}$/, "")} foot={`to ${day(d.totals.productionTo)}`} />
          <Metric label="Deforestation checks" value={`${d.totals.clear} / ${d.totals.plots}`} foot="Clear after 31 Dec 2020" tone="ok" />
          <Metric label="HS code" value="0901 11" foot="Coffee, not roasted" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
          <PlotMap plots={d.plots.map((p, i) => ({ id: `${i}`, code: p.code, lat: p.lat, lon: p.lon, polygon: p.polygon, status: p.checkStatus }))} height={440} caption="plot locations in this pack" />
          <div className="space-y-4">
            <Panel title="Files" flush>
              <ul className="divide-y">
                {PACK_FILES.map((f) => {
                  const I = ICON[f.name] ?? FileText;
                  return (
                    <li key={f.name}>
                      <a href={`/api/share/${token}/files/${f.name}`} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/60">
                        <I className="size-4 text-primary" />
                        <span className="flex-1">
                          <span className="block font-mono text-sm font-medium">{f.name}</span>
                          <span className="block text-[12.5px] text-muted-foreground">{f.note}</span>
                        </span>
                        <Download className="size-4 text-muted-foreground" />
                      </a>
                    </li>
                  );
                })}
              </ul>
              <p className="border-t px-5 py-3 text-xs text-muted-foreground">Farmer names, IDs and phone numbers are not included. Plot data is shared with the farmers&apos; recorded consent. Downloads are logged.</p>
            </Panel>
            <Panel eyebrow="After filing in TRACES" title="Report your DDS reference">
              {pack.ddsRef ? <p className="text-sm">✓ Reported: <Id>{pack.ddsRef}</Id></p> : <DdsForm token={token} />}
            </Panel>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
