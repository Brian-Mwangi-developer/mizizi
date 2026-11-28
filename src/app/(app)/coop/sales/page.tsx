import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Id, Metric, PageHeader, Panel, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { salesList } from "@/lib/data/coop";
import { day, kg, num, usd } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Sales" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Sales />
    </Suspense>
  );
}

async function Sales() {
  const ctx = await requireOrg("cooperative");
  const rows = await salesList(ctx.org.id);
  const value = rows.reduce((a, r) => a + r.s.kgClean * r.s.priceUsdPerKg, 0);
  const kgSold = rows.reduce((a, r) => a + r.s.kgClean, 0);
  const nce = rows.filter((r) => r.s.channel === "nce").reduce((a, r) => a + r.s.kgClean, 0);
  const onPlatform = rows.filter((r) => r.s.buyerOrgId).length;
  return (
    <div className="space-y-6">
      <PageHeader title="Sales" description="Each sale is linked to the graded lot, or part of it, that the buyer took. That link is what lets a licensed exporter trace exactly what they bought back to plots. Record new sales from the lot's page." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label="Sold this season" value={num(kgSold)} unit="kg" />
        <Metric label="Sale value" value={`USD ${num(value)}`} foot={`Average ${usd(value / Math.max(kgSold, 1))}/kg`} />
        <Metric label="Through the NCE" value={`${Math.round((nce / Math.max(kgSold, 1)) * 100)}%`} foot="The rest by direct sale" />
        <Metric label="Buyers on Mizizi Trace" value={`${onPlatform} of ${rows.length}`} foot="These sales can be traced by the buyer" />
      </div>
      <Panel flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">Sale</TableHead>
                <TableHead>Graded lot</TableHead>
                <TableHead>From</TableHead>
                <TableHead>Channel</TableHead>
                <TableHead>Buyer</TableHead>
                <TableHead className="text-right">Kg</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="pr-5">Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ s, graded, parchmentCode }) => (
                <TableRow key={s.id}>
                  <TableCell className="pl-5"><Id className="font-semibold">{s.code}</Id></TableCell>
                  <TableCell>
                    <Id>{graded.code}</Id>
                    {s.kgClean < graded.kgClean ? <span className="ml-1.5 text-xs text-muted-foreground">part</span> : null}
                  </TableCell>
                  <TableCell>
                    <Link href={`/coop/lots/${graded.parchmentLotId}`} className="text-primary hover:underline"><Id>{parchmentCode}</Id></Link>
                  </TableCell>
                  <TableCell>{s.channel === "nce" ? "NCE auction" : "Direct sale"}</TableCell>
                  <TableCell>{s.buyerName}{s.buyerOrgId ? <span className="ml-1.5 text-xs text-primary">· on Mizizi Trace</span> : null}</TableCell>
                  <TableCell className="text-right tabular">{kg(s.kgClean)}</TableCell>
                  <TableCell className="text-right tabular">{usd(s.priceUsdPerKg)}</TableCell>
                  <TableCell className="pr-5 whitespace-nowrap text-muted-foreground">{day(s.soldOn)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
