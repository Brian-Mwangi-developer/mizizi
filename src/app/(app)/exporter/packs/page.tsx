import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Id, Metric, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { packList } from "@/lib/data/exporter";
import { date, kg } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Reports & DDS packs" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Packs />
    </Suspense>
  );
}

async function Packs() {
  const ctx = await requireOrg("exporter");
  const rows = await packList(ctx.org.id);
  const issued = rows.filter((r) => r.pack.status === "generated");
  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & DDS packs"
        description="Every evidence pack you've generated: its version, who downloaded it, and the DDS reference once your EU buyer has filed it in TRACES. Corrections create a new version; old versions stay verifiable and show as superseded."
        actions={
          <Link href="/exporter/packs/new" className={buttonVariants({ className: "h-10 px-4" })}>
            <Plus /> New pack
          </Link>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Packs issued" value={issued.length} />
        <Metric label="DDS filed by importers" value={issued.filter((r) => r.pack.ddsRef).length} foot="Reference numbers received" tone="ok" />
        <Metric label="Waiting for the importer" value={issued.filter((r) => !r.pack.ddsRef).length} />
        <Metric label="Drafts" value={rows.filter((r) => r.pack.status === "draft").length} foot="Not signed yet" />
      </div>
      <Panel flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Pack</TableHead>
                <TableHead>Shipment</TableHead>
                <TableHead>EU operator</TableHead>
                <TableHead className="text-right">Lots</TableHead>
                <TableHead className="text-right">Net kg</TableHead>
                <TableHead>Generated</TableHead>
                <TableHead className="pr-5">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.pack.id} className={r.pack.status === "superseded" ? "text-muted-foreground" : undefined}>
                  <TableCell className="pl-5">
                    <Link href={`/exporter/packs/${r.pack.id}`} className="font-semibold text-primary hover:underline">
                      <Id>{r.pack.code}</Id> <span className="text-xs">v{r.pack.version}</span>
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Id>{r.pack.shipmentRef}</Id>
                    {r.pack.container ? <p className="font-mono text-xs text-muted-foreground">{r.pack.container}</p> : null}
                  </TableCell>
                  <TableCell>{r.pack.operatorName}, {r.pack.operatorCountry}</TableCell>
                  <TableCell className="text-right tabular">{r.lots}</TableCell>
                  <TableCell className="text-right tabular">{kg(r.kg)}</TableCell>
                  <TableCell className="text-muted-foreground">{date(r.pack.generatedAt)}</TableCell>
                  <TableCell className="pr-5">
                    {r.pack.status === "superseded" ? <Status tone="neutral">Superseded</Status> : r.pack.status === "draft" ? <Status tone="info">Draft</Status> : r.pack.ddsRef ? <Status tone="ok">DDS filed</Status> : r.downloads ? <Status tone="info">Downloaded · awaiting DDS</Status> : <Status tone="ok">Issued</Status>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
