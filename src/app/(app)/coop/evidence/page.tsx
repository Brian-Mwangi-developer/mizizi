import type { Metadata } from "next";
import { Suspense } from "react";
import { Id, Metric, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { accessLogFor, memberList } from "@/lib/data/coop";
import { dateTime } from "@/lib/format";
import { requireOrg } from "@/lib/session";

export const metadata: Metadata = { title: "Consent & access" };
export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton metrics={3} />}>
      <Evidence />
    </Suspense>
  );
}

const BASIS = { consent: ["ok", "Consent on file"], correction: ["info", "Correction"], own_record: ["neutral", "Co-op record"] } as const;

async function Evidence() {
  const ctx = await requireOrg("cooperative");
  const [log, members] = await Promise.all([accessLogFor(ctx.org.id), memberList(ctx.org.id)]);
  const outside = log.filter((l) => l.actorOrgId !== ctx.org.id && l.basis === "consent");
  return (
    <div className="space-y-6">
      <PageHeader title="Consent & access" description="Farmers don't use Mizizi Trace, so the cooperative holds their consent and can tell any member who opened their plot data. Buyers only ever see plot codes, geometry and kilograms." />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Metric label="Consent recorded" value={`${members.filter((m) => m.consent).length} of ${members.length}`} foot="Members sharing plot location" />
        <Metric label="Opened by buyers" value={outside.length} foot="Exporter and importer accesses" />
        <Metric label="Withdrawn or pending" value={members.filter((m) => !m.consent).length} foot="Their plots are kept out of new packs" tone="warn" />
      </div>
      <Panel title="Access log" flush>
        <TableWrap>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>What</TableHead>
                <TableHead>Subject</TableHead>
                <TableHead className="text-right">Farmers</TableHead>
                <TableHead className="pr-5">Basis</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {log.map((l) => {
                const [tone, label] = BASIS[l.basis];
                return (
                  <TableRow key={l.id}>
                    <TableCell className="pl-5 whitespace-nowrap text-muted-foreground">{dateTime(l.at)}</TableCell>
                    <TableCell className="font-medium">{l.actorName}</TableCell>
                    <TableCell>{l.action}</TableCell>
                    <TableCell><Id>{l.subject}</Id></TableCell>
                    <TableCell className="text-right tabular">{l.farmerCount}</TableCell>
                    <TableCell className="pr-5"><Status tone={tone}>{label}</Status></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableWrap>
      </Panel>
    </div>
  );
}
