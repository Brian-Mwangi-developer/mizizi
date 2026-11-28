"use client";

import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Status } from "@/components/app/parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { createPackAction } from "@/lib/actions/exporter";
import { cn } from "cn";

type Lot = { saleId: string; saleCode: string; gradedCode: string; coop: string; kg: number; plots: number; ready: boolean; blocker: string | null; packed: string | null };

export function PackBuilder({ lots, preselected }: { lots: Lot[]; preselected: string[] }) {
  const router = useRouter();
  const [sel, setSel] = useState<Record<string, string>>(() => Object.fromEntries(lots.filter((l) => preselected.includes(l.saleId)).map((l) => [l.saleId, String(l.kg)])));
  const [pending, start] = useTransition();
  const chosen = lots.filter((l) => sel[l.saleId] !== undefined);
  const total = chosen.reduce((a, l) => a + (Number(sel[l.saleId]) || 0), 0);
  const blocked = chosen.filter((l) => !l.ready);

  return (
    <form
      className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_400px]"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await createPackAction({
            shipmentRef: String(fd.get("shipment")),
            container: String(fd.get("container")),
            route: String(fd.get("route")),
            operatorName: String(fd.get("operator")),
            operatorCountry: String(fd.get("country")),
            operatorEmail: String(fd.get("email")),
            items: chosen.map((l) => ({ saleId: l.saleId, kgClean: Number(sel[l.saleId]) })),
          });
          if (!r.ok) return void toast.error(r.error);
          toast.success(`${r.code} created as a draft`, { description: "Review the checks, then sign to generate the files." });
          router.push(`/exporter/packs/${r.id}`);
        });
      }}
    >
      <section className="overflow-hidden rounded-[14px] border bg-card">
        <header className="border-b px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">Lots in this shipment</h2>
        </header>
        <ul className="divide-y">
          {lots.map((l) => {
            const on = sel[l.saleId] !== undefined;
            return (
              <li key={l.saleId} className={cn("flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center", on && "bg-soft/50")}>
                <label className="flex flex-1 items-start gap-3">
                  <Checkbox
                    checked={on}
                    onCheckedChange={(v) =>
                      setSel((s) => {
                        const n = { ...s };
                        if (v) n[l.saleId] = String(l.kg);
                        else delete n[l.saleId];
                        return n;
                      })
                    }
                    className="mt-0.5"
                    aria-label={`Include ${l.gradedCode}`}
                  />
                  <span className="min-w-0">
                    <span className="block font-mono text-sm font-semibold">{l.gradedCode}</span>
                    <span className="block text-[13px] text-muted-foreground">
                      {l.coop} · {l.saleCode} · {l.kg.toLocaleString("en-KE")} kg bought · {l.plots} plots
                    </span>
                    <span className="mt-1.5 flex flex-wrap gap-2">
                      {l.ready ? <Status tone="ok">EUDR ready</Status> : <Status tone="err">{l.blocker}</Status>}
                      {l.packed ? <Status tone="neutral">In {l.packed}</Status> : null}
                    </span>
                  </span>
                </label>
                {on ? (
                  <label className="flex items-center gap-2 text-sm sm:w-48">
                    <span className="text-muted-foreground">kg</span>
                    <Input inputMode="decimal" value={sel[l.saleId]} onChange={(e) => setSel((s) => ({ ...s, [l.saleId]: e.target.value.replace(/[^\d.]/g, "") }))} className="h-9 text-right font-mono" aria-label={`Kilograms of ${l.gradedCode}`} />
                  </label>
                ) : null}
              </li>
            );
          })}
          {!lots.length ? <li className="px-5 py-10 text-center text-sm text-muted-foreground">No purchases yet. Lots appear when a cooperative records a sale to you.</li> : null}
        </ul>
      </section>

      <aside className="space-y-4">
        <section className="rounded-[14px] border bg-card p-5">
          <h2 className="mb-4 text-[15px] font-semibold">Shipment and EU operator</h2>
          <FieldGroup>
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="shipment">Shipment ref</FieldLabel>
                <Input id="shipment" name="shipment" required placeholder="SHP-0402" className="h-10 font-mono" />
              </Field>
              <Field>
                <FieldLabel htmlFor="container">Container</FieldLabel>
                <Input id="container" name="container" placeholder="MSCU-123456" className="h-10 font-mono" />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="route">Route</FieldLabel>
              <Input id="route" name="route" placeholder="Mombasa to Rotterdam" className="h-10" />
            </Field>
            <Field>
              <FieldLabel htmlFor="operator">EU operator (importer)</FieldLabel>
              <Input id="operator" name="operator" required placeholder="Rotterdam Green Coffee BV" className="h-10" />
            </Field>
            <div className="grid grid-cols-[80px_1fr] gap-3">
              <Field>
                <FieldLabel htmlFor="country">Country</FieldLabel>
                <Input id="country" name="country" required maxLength={2} placeholder="NL" className="h-10 uppercase" />
              </Field>
              <Field>
                <FieldLabel htmlFor="email">Contact email</FieldLabel>
                <Input id="email" name="email" type="email" placeholder="dds@importer.eu" className="h-10" />
              </Field>
            </div>
          </FieldGroup>
        </section>
        <section className="rounded-[14px] border bg-card p-5">
          <p className="text-sm text-muted-foreground">Net mass</p>
          <p className="font-heading text-3xl font-bold tracking-[-0.03em] tabular">{total.toLocaleString("en-KE")} kg</p>
          <p className="text-[13px] text-muted-foreground">{chosen.length} lot{chosen.length === 1 ? "" : "s"} · about {Math.round(total / 60)} bags of 60 kg</p>
          {blocked.length ? <p className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">▲ {blocked.length} lot{blocked.length === 1 ? " isn't" : "s aren't"} EUDR ready. You can save the draft, but it can&apos;t be signed until fixed.</p> : chosen.length ? <p className="mt-3 flex items-center gap-1.5 text-[13px] text-ok"><Check className="size-4" /> Every lot is ready to sign</p> : null}
          <Button type="submit" className="mt-4 h-11 w-full" disabled={!chosen.length || pending}>
            {pending ? <Spinner /> : null}
            Create draft pack
          </Button>
        </section>
      </aside>
    </form>
  );
}
