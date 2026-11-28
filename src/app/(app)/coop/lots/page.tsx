import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EvidenceStatus, MassStatus, StageStatus } from "@/components/app/lot-bits";
import { Id, PageHeader, Panel, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { lotSummaries } from "@/lib/data/coop";
import { day, kg } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Lots & outturns" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Lots />
    </Suspense>
  );
}

async function Lots() {
  const ctx = await requireOrg("cooperative");
  const lots = await lotSummaries(ctx.org.id);
  return (
    <div className="space-y-6">
      <PageHeader title="Lots & outturns" description="Deliveries pool into parchment lots at each factory. The dry mill's outturn splits a parchment lot into graded lots. Every pool and split keeps its kilograms, so each kilogram sold resolves to plots." />
      <Panel flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Lot</TableHead>
                <TableHead>Stage</TableHead>
                <TableHead>Factory</TableHead>
                <TableHead>Pooled</TableHead>
                <TableHead className="text-right">Farmers</TableHead>
                <TableHead className="text-right">Cherry</TableHead>
                <TableHead className="text-right">Parchment</TableHead>
                <TableHead className="text-right">Clean</TableHead>
                <TableHead>Mass balance</TableHead>
                <TableHead className="pr-5">Evidence</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lots.map((l) => (
                <TableRow key={l.id}>
                  <TableCell className="pl-5">
                    <Link href={`/coop/lots/${l.id}`} className="font-semibold text-primary hover:underline">
                      <Id>{l.code}</Id>
                    </Link>
                  </TableCell>
                  <TableCell><StageStatus status={l.status} /></TableCell>
                  <TableCell className="text-muted-foreground">{l.factoryName}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{day(l.pooledFrom)} to {day(l.pooledTo)}</TableCell>
                  <TableCell className="text-right tabular">{l.farmers}</TableCell>
                  <TableCell className="text-right tabular">{kg(l.cherryKg)}</TableCell>
                  <TableCell className="text-right tabular">{kg(l.parchmentKg)}</TableCell>
                  <TableCell className="text-right tabular">{l.gradedKg ? kg(l.gradedKg) : "–"}</TableCell>
                  <TableCell><MassStatus lot={l} /></TableCell>
                  <TableCell className="pr-5"><EvidenceStatus lot={l} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
