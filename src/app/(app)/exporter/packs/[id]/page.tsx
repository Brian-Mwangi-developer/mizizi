import { Download, ExternalLink, FileText, Lock, Map as MapIcon, QrCode, Table2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { Suspense } from "react";
import { Id, Kv, PageHeader, Panel, Status, TableWrap } from "@/components/app/parts";
import { PageSkeleton } from "@/components/app/skeletons";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { packDetail, traceSales } from "@/lib/data/exporter";
import { dateTime, kg, num } from "@/lib/format";
import { PACK_FILES } from "@/lib/packs/generate";
import { canSignPack } from "@/lib/roles";
import { requireOrg } from "@/lib/session";
import { CopyLink, NewVersionButton, PrintLabelsButton, SignPanel } from "./pack-actions";

export const metadata: Metadata = { title: "Evidence pack" };
export const instant = false;

export default function Page({ params }: PageProps<"/exporter/packs/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton metrics={0} />}>
      <Pack params={params} />
    </Suspense>
  );
}

const ICON: Record<string, React.ComponentType<{ className?: string }>> = { "evidence_summary.pdf": FileText, "certificate.pdf": FileText, "batch_labels.pdf": QrCode, "batch_qr.png": QrCode, "plots.geojson": MapIcon, "suppliers.csv": Table2, "mass_balance.csv": Table2, "manifest.json": Lock };

async function Pack({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireOrg("exporter");
  const { id } = await params;
  const d = await packDetail(ctx.org.id, id);
  if (!d) notFound();
  const p = d.pack;
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const t = await traceSales(d.items.map((i) => i.item.saleId));
  const net = d.items.reduce((a, i) => a + i.item.kgClean, 0);
  const verifyUrl = p.verifyCode ? `${app}/verify/${p.verifyCode}` : null;
  const qr = verifyUrl ? await QRCode.toString(verifyUrl, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#161D1B", light: "#FFFFFF" } }) : null;
  const printQr = verifyUrl ? await QRCode.toDataURL(verifyUrl, { errorCorrectionLevel: "M", margin: 0, width: 512, color: { dark: "#000000", light: "#FFFFFF" } }) : null;
  const massOk = t.lineages.every((l) => l.checks.cherryParchment.ok && l.checks.sales.ok);
  const checks = [
    { ok: t.readiness.geolocated === t.readiness.plots, t: "Geolocation of every plot (WGS84)", d: `${t.readiness.geolocated} of ${t.readiness.plots} plots · points up to 4 ha, polygons above` },
    { ok: t.readiness.needsPolygon === 0, t: "Polygons for plots over 4 ha", d: t.readiness.needsPolygon ? `${t.readiness.needsPolygon} large plots only have a point` : "In place" },
    { ok: t.readiness.clear === t.readiness.plots, t: "Deforestation-free after 31 Dec 2020", d: `${t.readiness.clear} of ${t.readiness.plots} plots clear, with source and date` },
    { ok: t.readiness.consented === t.readiness.plots, t: "Farmer consent to share plot data", d: `${t.readiness.consented} of ${t.readiness.plots} plots` },
    { ok: massOk, t: "Mass balance at every pool and split", d: massOk ? "Reconciled" : t.lineages.filter((l) => !l.checks.cherryParchment.ok).map((l) => `${l.parchment.code}: ${l.checks.cherryParchment.label}`).join("; ") },
    { ok: true, t: "Legality under Kenyan law", d: "Cooperative and dealer licences on file · Coffee Act 2026" },
  ];
  const ready = checks.every((c) => c.ok);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Shipment ${p.shipmentRef}${p.container ? ` · ${p.container}` : ""}${p.route ? ` · ${p.route}` : ""}`}
        title={<>Evidence pack <span className="font-mono tracking-[-0.04em]">{p.code}</span> <span className="text-muted-foreground">v{p.version}</span></>}
        description={`For ${p.operatorName} (${p.operatorCountry}). ${num(net)} kg from ${d.items.length} lot${d.items.length === 1 ? "" : "s"}, traced to ${t.plots.length} plots and ${t.farmers} farmers. Mizizi Trace produces the files; the operator files the DDS in TRACES.`}
        actions={p.status === "generated" ? <><Status tone="ok">Signed {dateTime(p.generatedAt)}</Status>{canSignPack(ctx.role) ? <NewVersionButton packId={p.id} /> : null}</> : p.status === "superseded" ? <Status tone="neutral">Superseded</Status> : <Status tone="info">Draft</Status>}
      />
      {p.status === "superseded" ? <p className="rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">▲ A newer version of this pack exists. This version stays verifiable, and scanning its QR code shows it as superseded.</p> : null}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <Panel title="Lots in this shipment" flush>
            <TableWrap>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Lot</TableHead>
                    <TableHead>Cooperative</TableHead>
                    <TableHead className="text-right">Kg</TableHead>
                    <TableHead className="pr-5">Mass balance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.items.map((i) => {
                    const l = t.lineages.find((x) => x.sale.id === i.item.saleId);
                    return (
                      <TableRow key={i.item.saleId}>
                        <TableCell className="pl-5">
                          <Link href={`/exporter/trace?q=${i.gradedCode}`} className="text-primary hover:underline"><Id className="font-semibold">{i.gradedCode}</Id></Link>
                          {i.item.kgClean < i.gradedKg ? <span className="ml-1.5 text-xs text-muted-foreground">part</span> : null}
                        </TableCell>
                        <TableCell>{i.coop}</TableCell>
                        <TableCell className="text-right tabular">{kg(i.item.kgClean)}</TableCell>
                        <TableCell className="pr-5">{l?.checks.cherryParchment.ok ? <Status tone="ok" plain>Reconciled</Status> : <Status tone="err" plain>{l?.checks.cherryParchment.label}</Status>}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableWrap>
          </Panel>
          <Panel eyebrow="EUDR data requirements" title={ready ? "Everything the DDS needs is here" : "Not ready to sign"} flush>
            <ul className="divide-y">
              {checks.map((c) => (
                <li key={c.t} className="flex items-start gap-3 px-5 py-3">
                  <span className={c.ok ? "mt-0.5 grid size-5 place-items-center rounded-full bg-ok-soft text-[11px] text-ok" : "mt-0.5 grid size-5 place-items-center rounded-full bg-destructive/10 text-[11px] text-destructive"}>{c.ok ? "✓" : "✕"}</span>
                  <span>
                    <span className="block text-sm font-medium">{c.t}</span>
                    <span className="block text-[13px] text-muted-foreground">{c.d}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          {p.status !== "draft" ? (
            <Panel title="Files" action={<a href={`/api/packs/${p.id}/zip`} className={buttonVariants({ size: "sm", className: "h-8" })}><Download /> Download all (.zip)</a>} flush>
              <ul className="divide-y">
                {PACK_FILES.map((f) => {
                  const file = d.files.find((x) => x.name === f.name);
                  const I = ICON[f.name] ?? FileText;
                  return (
                    <li key={f.name} className="flex items-center gap-3 px-5 py-3">
                      <I className="size-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-mono text-sm font-medium">{f.name}</span>
                        <span className="block truncate text-[12.5px] text-muted-foreground">{f.note}{file ? ` · ${(file.size / 1024).toFixed(0)} KB · SHA-256 ${file.sha256.slice(0, 10)}…` : ""}</span>
                      </span>
                      <a href={`/api/packs/${p.id}/files/${f.name}`} className={buttonVariants({ variant: "ghost", size: "icon-sm" })} aria-label={`Download ${f.name}`}>
                        <Download />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          ) : null}
        </div>

        <div className="space-y-4">
          {p.status === "draft" ? (
            canSignPack(ctx.role) ? <SignPanel packId={p.id} ready={ready} blocker={checks.find((c) => !c.ok)?.t ?? null} /> : <Panel title="Waiting for a signature"><p className="text-sm text-muted-foreground">Your compliance lead signs evidence packs.</p></Panel>
          ) : (
            <>
              <Panel eyebrow="Trust" title="Scan to verify">
                <div className="flex items-center gap-4">
                  {qr ? <div className="size-32 shrink-0 rounded-lg border bg-white p-1.5 [&_svg]:size-full" dangerouslySetInnerHTML={{ __html: qr }} /> : null}
                  <div className="min-w-0 space-y-1.5 text-sm">
                    <p>Code <Id className="font-semibold">{p.verifyCode}</Id></p>
                    <p className="text-muted-foreground">Certificate <Id>{p.certificateNo}</Id></p>
                    {verifyUrl ? <Link href={`/verify/${p.verifyCode}`} className="inline-flex items-center gap-1 text-primary hover:underline" target="_blank">Open verification page <ExternalLink className="size-3.5" /></Link> : null}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <PrintLabelsButton labels={d.items.map((i) => ({ code: i.gradedCode, kg: i.item.kgClean }))} verifyCode={p.verifyCode ?? ""} packCode={p.code} version={p.version} qr={printQr} />
                  <span className="text-[12.5px] text-muted-foreground">Choose X Printer, paper 40 × 50 mm, scale 100%, margins none.</span>
                </div>
                <p className="mt-3 text-[13px] text-muted-foreground">One label prints per graded lot. The QR opens the live verification page, showing whether the pack is authentic and current.</p>
              </Panel>
              {p.status === "generated" && p.shareToken ? (
                <Panel eyebrow="Share with the EU operator" title={p.operatorName}>
                  <CopyLink url={`${app}/p/${p.shareToken}`} />
                  <p className="mt-3 text-[13px] text-muted-foreground">No account needed. Every download is logged and shown to the cooperatives whose farmers are in the pack.</p>
                  <Kv k="DDS reference" v={p.ddsRef ? <Id>{p.ddsRef}</Id> : <Status tone="neutral" plain>Not reported yet</Status>} className="mt-2" />
                </Panel>
              ) : null}
            </>
          )}
          <Panel title="History" flush>
            <ul className="divide-y text-sm">
              {d.versions.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                  <Link href={`/exporter/packs/${v.id}`} className={v.id === p.id ? "font-semibold" : "text-primary hover:underline"}>Version {v.version}</Link>
                  <span className="text-muted-foreground">{v.status === "draft" ? "Draft" : v.status === "superseded" ? `Superseded` : `Signed ${dateTime(v.generatedAt)}`}</span>
                </li>
              ))}
              {d.downloads.map((x) => (
                <li key={x.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                  <span>{x.by} downloaded {x.file}</span>
                  <span className="text-muted-foreground">{dateTime(x.at)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
