"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { updatePlotAction } from "@/lib/actions/coop";
import { SatelliteCheckButton } from "./satellite-check";

type P = { id: string; code: string; lat: number | null; lon: number | null; areaHa: number; geometryType: string; checkStatus: "clear" | "recheck" | "flagged" | "unchecked" };

const LABEL = { clear: "Clear: no forest loss after 31 Dec 2020", recheck: "Needs re-check", flagged: "Flagged: possible forest loss", unchecked: "Not checked yet" } as const;

export function PlotEditButton({ plot, satelliteReady = false }: { plot: P; satelliteReady?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<P["checkStatus"]>(plot.checkStatus === "unchecked" ? "clear" : plot.checkStatus);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className="h-7" />}>{plot.geometryType === "none" ? "Map" : "Edit"}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await updatePlotAction({ plotId: plot.id, lat: Number(fd.get("lat")), lon: Number(fd.get("lon")), checkStatus: status, checkSource: String(fd.get("source") ?? "") });
              if (!r.ok) return void toast.error(r.error);
              toast.success(`${plot.code} updated`, { description: status === "clear" ? "Lots with this plot are one step closer to EU ready." : "Saved. Lots with this plot stay blocked until the check is clear." });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Plot {plot.code}</DialogTitle>
            <DialogDescription>Record the coffee plot&apos;s location (not the homestead) and the result of its deforestation check. {plot.areaHa > 4 ? "This plot is over 4 ha, so the EUDR needs a polygon: import it from the mapping survey." : "Plots up to 4 ha need a single point."}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <div className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="lat">Latitude</FieldLabel>
                <Input id="lat" name="lat" inputMode="decimal" defaultValue={plot.lat ?? ""} required placeholder="-0.42110" className="h-10 font-mono" />
              </Field>
              <Field>
                <FieldLabel htmlFor="lon">Longitude</FieldLabel>
                <Input id="lon" name="lon" inputMode="decimal" defaultValue={plot.lon ?? ""} required placeholder="36.98740" className="h-10 font-mono" />
              </Field>
            </div>
            {plot.geometryType !== "none" ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3">
                <p className="text-[13px] text-muted-foreground">Check this plot against the EU 2020 forest map and forest loss since 2021.</p>
                <SatelliteCheckButton plotIds={[plot.id]} ready={satelliteReady} label="Check by satellite" size="sm" onDone={() => setOpen(false)} />
              </div>
            ) : null}
            <Field>
              <FieldLabel>Deforestation check (by hand)</FieldLabel>
              <Select value={status} onValueChange={(v) => setStatus(v as P["checkStatus"])} items={LABEL}>
                <SelectTrigger className="h-10 w-full data-[size=default]:h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(LABEL) as P["checkStatus"][]).map((k) => (
                    <SelectItem key={k} value={k}>
                      {LABEL[k]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="source">Source</FieldLabel>
              <Input id="source" name="source" defaultValue="EU Forest Observatory (2020 baseline)" className="h-10" />
              <FieldDescription>Stored with today&apos;s date as evidence.</FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner /> : null}
              Save plot
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
