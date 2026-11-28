import Link from "next/link";
import { Id, Status, TableWrap } from "@/components/app/parts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { purchasedLots } from "@/lib/data/exporter";
import { day, kg, usd } from "@/lib/format";

export function PurchasedTable({ rows }: { rows: Awaited<ReturnType<typeof purchasedLots>> }) {
  return (
    <TableWrap>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-5">Lot</TableHead>
            <TableHead>Cooperative</TableHead>
            <TableHead>Bought</TableHead>
            <TableHead className="text-right">Kg</TableHead>
            <TableHead className="text-right">Plots</TableHead>
            <TableHead>Geolocation</TableHead>
            <TableHead>Post-2020 check</TableHead>
            <TableHead className="pr-5">EUDR</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.sale.id}>
              <TableCell className="pl-5">
                <Link href={`/exporter/trace?q=${encodeURIComponent(r.graded.code)}`} className="font-semibold text-primary hover:underline">
                  <Id>{r.graded.code}</Id>
                </Link>
                <p className="font-mono text-xs text-muted-foreground">
                  {r.sale.code}
                  {r.sale.kgClean < r.graded.kgClean ? " · part lot" : ""}
                </p>
              </TableCell>
              <TableCell>{r.coop.name}</TableCell>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                {r.sale.channel === "nce" ? "NCE" : "Direct"} · {day(r.sale.soldOn)}
                <p className="text-xs">{usd(r.sale.priceUsdPerKg)}/kg</p>
              </TableCell>
              <TableCell className="text-right tabular">{kg(r.sale.kgClean)}</TableCell>
              <TableCell className="text-right tabular">{r.plots}</TableCell>
              <TableCell>{r.readiness.geolocated === r.readiness.plots ? <Status tone="ok" plain>100%</Status> : <Status tone="warn" plain>{r.readiness.plots - r.readiness.geolocated} missing</Status>}</TableCell>
              <TableCell>{r.readiness.clear === r.readiness.plots ? <Status tone="ok" plain>All clear</Status> : <Status tone="warn" plain>{r.readiness.plots - r.readiness.clear} to check</Status>}</TableCell>
              <TableCell className="pr-5">
                {r.pack ? (
                  <Link href="/exporter/packs" className="hover:underline">
                    <Status tone={r.pack.status === "generated" ? "ok" : "info"}>{r.pack.code} {r.pack.status === "generated" ? "issued" : "draft"}</Status>
                  </Link>
                ) : r.readiness.ready ? (
                  <Status tone="ok">Ready for a pack</Status>
                ) : (
                  <Status tone="err">Blocked</Status>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableWrap>
  );
}
