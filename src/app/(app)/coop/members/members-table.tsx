"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Id, Panel, Status, TableWrap } from "@/components/app/parts";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { kes, kg } from "@/lib/format";

type Row = { id: string; name: string; memberNo: string; factory: string; consent: boolean; plots: number; unmapped: number; recheck: number; unchecked: number; kg: number; lastPaid: number | null };

export function MembersTable({ rows }: { rows: Row[] }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return rows.filter((r) => (!t || r.name.toLowerCase().includes(t) || r.memberNo.toLowerCase().includes(t)) && (filter === "all" || (filter === "unmapped" && r.unmapped) || (filter === "consent" && !r.consent) || (filter === "recheck" && r.recheck)));
  }, [rows, q, filter]);
  return (
    <Panel flush>
      <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center">
        <div className="relative md:w-80">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or member number" className="h-9 pl-9" aria-label="Search members" />
        </div>
        <ToggleGroup value={[filter]} onValueChange={(v) => setFilter(v[0] ?? "all")} variant="outline" size="sm" className="flex-wrap">
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="unmapped">Not mapped</ToggleGroupItem>
          <ToggleGroupItem value="recheck">Re-check</ToggleGroupItem>
          <ToggleGroupItem value="consent">No consent</ToggleGroupItem>
        </ToggleGroup>
        <span className="text-sm text-muted-foreground md:ml-auto">{shown.length.toLocaleString("en-KE")} members</span>
      </div>
      <TableWrap>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">Member</TableHead>
              <TableHead>No.</TableHead>
              <TableHead>Factory</TableHead>
              <TableHead>Plots</TableHead>
              <TableHead>Consent</TableHead>
              <TableHead className="text-right">Season cherry</TableHead>
              <TableHead className="pr-5 text-right">Last payout</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.slice(0, 200).map((r) => (
              <TableRow key={r.id}>
                <TableCell className="pl-5">
                  <Link href={`/coop/members/${r.id}`} className="font-medium hover:underline">
                    {r.name}
                  </Link>
                </TableCell>
                <TableCell><Id className="text-muted-foreground">{r.memberNo}</Id></TableCell>
                <TableCell className="text-muted-foreground">{r.factory}</TableCell>
                <TableCell>{r.unmapped ? <Status tone="err" plain>{r.unmapped} not mapped</Status> : r.recheck ? <Status tone="warn" plain>{r.plots} · re-check</Status> : r.unchecked ? <Status tone="warn" plain>{r.unchecked} not checked</Status> : <Status tone="ok" plain>{r.plots} verified</Status>}</TableCell>
                <TableCell>{r.consent ? <Status tone="ok">Signed</Status> : <Status tone="warn">Pending</Status>}</TableCell>
                <TableCell className="text-right tabular">{kg(r.kg)}</TableCell>
                <TableCell className="pr-5 text-right tabular text-muted-foreground">{r.lastPaid != null ? kes(r.lastPaid) : "–"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableWrap>
      {!shown.length ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">No members match.</p> : null}
    </Panel>
  );
}
