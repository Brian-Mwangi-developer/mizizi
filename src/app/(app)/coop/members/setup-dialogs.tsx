"use client";

import { Factory, MapPin, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { addFactoryAction, addMemberAction, addPlotAction } from "@/lib/actions/coop";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

function Submit({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <DialogFooter>
      <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
      <Button type="submit" disabled={pending}>
        {pending ? <Spinner /> : null}
        {children}
      </Button>
    </DialogFooter>
  );
}

/** Plot name, area and an optional GPS point. Plots without a point can be mapped later. */
function PlotFields() {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_140px]">
        <Field>
          <FieldLabel htmlFor="plotName">Plot name</FieldLabel>
          <Input id="plotName" name="plotName" required placeholder="Home shamba" className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor="areaHa">Area (ha)</FieldLabel>
          <Input id="areaHa" name="areaHa" inputMode="decimal" required placeholder="0.8" className="h-10 font-mono" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="lat">Latitude</FieldLabel>
          <Input id="lat" name="lat" inputMode="decimal" placeholder="-0.42110" className="h-10 font-mono" />
        </Field>
        <Field>
          <FieldLabel htmlFor="lon">Longitude</FieldLabel>
          <Input id="lon" name="lon" inputMode="decimal" placeholder="36.98740" className="h-10 font-mono" />
        </Field>
      </div>
      <FieldDescription>Take the point standing in the coffee, not at the homestead. Leave both empty to map it later; the plot can&apos;t go into an EU evidence pack until it&apos;s mapped and checked.</FieldDescription>
    </>
  );
}

const plotInput = (fd: FormData) => ({ plotName: str(fd, "plotName"), areaHa: Number(str(fd, "areaHa")), lat: str(fd, "lat") || undefined, lon: str(fd, "lon") || undefined });

export function AddFactoryDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" className="h-10 px-4" />}>
        <Factory /> Add factory
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await addFactoryAction({ name: str(fd, "name"), code: str(fd, "code"), cherryToParchment: Number(str(fd, "ratio")), tolerancePct: Number(str(fd, "tolerance")) });
              if (!r.ok) return void toast.error(r.error);
              toast.success(`${str(fd, "name")} added`, { description: "Register the members who deliver there next." });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Add a factory</DialogTitle>
            <DialogDescription>A wet mill where members deliver cherry. Its ratio and tolerance are used to check every parchment lot.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_110px]">
              <Field>
                <FieldLabel htmlFor="name">Factory name</FieldLabel>
                <Input id="name" name="name" required placeholder="Kagumoini Factory" className="h-10" />
              </Field>
              <Field>
                <FieldLabel htmlFor="code">Receipt code</FieldLabel>
                <Input id="code" name="code" required maxLength={3} placeholder="KG" className="h-10 font-mono uppercase" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="ratio">Cherry to parchment</FieldLabel>
                <Input id="ratio" name="ratio" inputMode="decimal" required defaultValue="5.4" className="h-10 font-mono" />
                <FieldDescription>kg of cherry per kg of parchment</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="tolerance">Tolerance (%)</FieldLabel>
                <Input id="tolerance" name="tolerance" inputMode="decimal" required defaultValue="1" className="h-10 font-mono" />
                <FieldDescription>allowed gap before a lot is flagged</FieldDescription>
              </Field>
            </div>
          </FieldGroup>
          <Submit pending={pending}>Add factory</Submit>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddMemberDialog({ factories, suggestedNo }: { factories: { id: string; name: string }[]; suggestedNo: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setFactoryId] = useState("");
  // Falls back to the first factory, including one added after this page loaded.
  const factoryId = factories.some((f) => f.id === picked) ? picked : (factories[0]?.id ?? "");
  const [consent, setConsent] = useState(false);
  const [pending, start] = useTransition();
  const none = !factories.length;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button className="h-10 px-4" disabled={none} title={none ? "Add a factory first" : undefined} />}>
        <UserPlus /> Add member
      </DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await addMemberAction({ factoryId, memberNo: str(fd, "memberNo"), name: str(fd, "name"), phone: str(fd, "phone"), idLast4: str(fd, "idLast4"), consent, ...plotInput(fd) });
              if (!r.ok) return void toast.error(r.error);
              toast.success(`${str(fd, "name")} registered`, { description: "The clerk can now record their deliveries.", action: { label: "Open member", onClick: () => router.push(`/coop/members/${r.id}`) } });
              setOpen(false);
              setConsent(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Register a member</DialogTitle>
            <DialogDescription>Members don&apos;t use the app. You keep their record, and they get SMS receipts and statements. Reference the county grower register; this doesn&apos;t replace it.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>Delivers to</FieldLabel>
                <Select value={factoryId} onValueChange={(v) => setFactoryId(String(v))} items={factories.map((f) => ({ value: f.id, label: f.name }))}>
                  <SelectTrigger className="h-10 w-full data-[size=default]:h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {factories.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="memberNo">Member number</FieldLabel>
                <Input id="memberNo" name="memberNo" required defaultValue={suggestedNo} className="h-10 font-mono uppercase" />
              </Field>
            </div>
            <Field>
              <FieldLabel htmlFor="name">Full name</FieldLabel>
              <Input id="name" name="name" required placeholder="Wanjiku Kamau" className="h-10" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_130px]">
              <Field>
                <FieldLabel htmlFor="phone">M-Pesa number</FieldLabel>
                <Input id="phone" name="phone" type="tel" required placeholder="0712 345 678" className="h-10 font-mono" />
              </Field>
              <Field>
                <FieldLabel htmlFor="idLast4">ID, last 4</FieldLabel>
                <Input id="idLast4" name="idLast4" inputMode="numeric" maxLength={4} placeholder="Optional" className="h-10 font-mono" />
              </Field>
            </div>
            <p className="pt-1 text-sm font-semibold">First coffee plot</p>
            <PlotFields />
            <div className="flex items-start gap-3 rounded-xl border px-4 py-3">
              <Checkbox id="consent" checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <Label htmlFor="consent" className="block text-sm leading-snug font-normal">
                The member agreed to share plot locations with buyers for EU evidence. Only plot codes, geometry and kilograms are shared, never names, IDs or phone numbers.
              </Label>
            </div>
          </FieldGroup>
          <Submit pending={pending}>Register member</Submit>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AddPlotDialog({ farmerId }: { farmerId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" variant="outline" className="h-8" />}>
        <MapPin /> Add plot
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await addPlotAction({ farmerId, ...plotInput(fd) });
              if (!r.ok) return void toast.error(r.error);
              toast.success(`Plot ${r.code} added`, { description: str(fd, "lat") ? "Record the deforestation check next." : "Map it and record the deforestation check next." });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Add a coffee plot</DialogTitle>
            <DialogDescription>Each delivery is recorded against the plot the cherry came from.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <PlotFields />
          </FieldGroup>
          <Submit pending={pending}>Add plot</Submit>
        </form>
      </DialogContent>
    </Dialog>
  );
}
