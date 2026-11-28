"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { enterOutturnAction, preparePayoutAction, recordSaleAction, weighParchmentAction } from "@/lib/actions/coop";

const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);

export function WeighForm({ lotId, expected }: { lotId: string; expected: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await weighParchmentAction({ lotId, parchmentKg: Number(fd.get("kg")), millName: String(fd.get("mill")) });
          if (!r.ok) return void toast.error(r.error);
          toast.success("Parchment weighed and sent to the mill", { description: "Mass balance updated. Enter the outturn when the statement arrives." });
          router.refresh();
        });
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="kg">Dry parchment (kg)</FieldLabel>
          <Input id="kg" name="kg" inputMode="decimal" required className="h-10 font-mono" placeholder={String(expected)} />
          <FieldDescription>About {expected.toLocaleString("en-KE")} kg expected from the factory ratio.</FieldDescription>
        </Field>
        <Field>
          <FieldLabel htmlFor="mill">Dry mill</FieldLabel>
          <Input id="mill" name="mill" required defaultValue="Central Dry Mill" className="h-10" />
        </Field>
      </FieldGroup>
      <Button type="submit" disabled={pending}>
        {pending ? <Spinner /> : null}
        Record and send to mill
      </Button>
    </form>
  );
}

const DEFAULT_GRADES = ["AA", "AB", "PB", "C", "E", "TT", "T"];

export function OutturnForm({ lotId, millName, parchmentKg }: { lotId: string; millName: string; parchmentKg: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [kgs, setKgs] = useState<Record<string, string>>({});
  const total = Object.values(kgs).reduce((a, v) => a + (Number(v) || 0), 0);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          const r = await enterOutturnAction({ lotId, millName: String(fd.get("mill")), statementNo: String(fd.get("no")), milledOn: String(fd.get("on")), grades: DEFAULT_GRADES.map((g) => ({ grade: g, kg: Number(kgs[g] || 0) })) });
          if (!r.ok) return void toast.error(r.error);
          toast.success("Outturn entered", { description: `${r.clean.toLocaleString("en-KE")} kg clean coffee across the graded lots.` });
          router.refresh();
        });
      }}
    >
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="mill">Mill</FieldLabel>
            <Input id="mill" name="mill" defaultValue={millName} required className="h-10" />
          </Field>
          <Field>
            <FieldLabel htmlFor="no">Statement no.</FieldLabel>
            <Input id="no" name="no" required placeholder="OT-2026-5600" className="h-10 font-mono" />
          </Field>
          <Field>
            <FieldLabel htmlFor="on">Milled on</FieldLabel>
            <Input id="on" name="on" type="date" defaultValue={today()} required className="h-10" />
          </Field>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Clean coffee by grade (kg)</p>
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
            {DEFAULT_GRADES.map((g) => (
              <label key={g} className="space-y-1">
                <span className="block text-center text-xs font-semibold text-muted-foreground">{g}</span>
                <Input inputMode="decimal" value={kgs[g] ?? ""} onChange={(e) => setKgs((s) => ({ ...s, [g]: e.target.value.replace(/[^\d.]/g, "") }))} className="h-10 text-center font-mono" aria-label={`${g} kg`} />
              </label>
            ))}
          </div>
          <p className="mt-2 text-[13px] text-muted-foreground">
            Total {total.toLocaleString("en-KE")} kg of {parchmentKg.toLocaleString("en-KE")} kg parchment{parchmentKg ? ` · ${((total / parchmentKg) * 100).toFixed(1)}% yield` : ""}
          </p>
        </div>
      </FieldGroup>
      <Button type="submit" disabled={pending || !total}>
        {pending ? <Spinner /> : null}
        Save outturn
      </Button>
    </form>
  );
}

export function SaleDialog({ graded, buyers }: { graded: { id: string; code: string; left: number }[]; buyers: { id: string; name: string }[] }) {
  const router = useRouter();
  const open0 = graded.filter((g) => g.left > 0);
  const [open, setOpen] = useState(false);
  const [gradedId, setGradedId] = useState(open0[0]?.id ?? "");
  const [buyer, setBuyer] = useState<string>(buyers[0]?.id ?? "other");
  const [channel, setChannel] = useState<"nce" | "direct">("nce");
  const [pending, start] = useTransition();
  if (!open0.length) return null;
  const left = graded.find((g) => g.id === gradedId)?.left ?? 0;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" className="h-8" />}>
        <Plus /> Record sale
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await recordSaleAction({ gradedLotId: gradedId, channel, buyerOrgId: buyer === "other" ? undefined : buyer, buyerName: String(fd.get("buyerName") ?? ""), kgClean: Number(fd.get("kg")), priceUsdPerKg: Number(fd.get("price")), soldOn: String(fd.get("on")) });
              if (!r.ok) return void toast.error(r.error);
              toast.success(`Sale ${r.code} recorded`, { description: buyer !== "other" ? "The buyer can now trace this lot to its plots." : "Linked to the graded lot." });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Record a sale</DialogTitle>
            <DialogDescription>Record what the buyer took from the graded lot, even if it&apos;s only part of it.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel>Graded lot</FieldLabel>
                <Select value={gradedId} onValueChange={(v) => setGradedId(String(v))} items={open0.map((g) => ({ value: g.id, label: g.code }))}>
                  <SelectTrigger className="h-10 w-full data-[size=default]:h-10 font-mono">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {open0.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.code}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>{left.toLocaleString("en-KE")} kg left to sell</FieldDescription>
              </Field>
              <Field>
                <FieldLabel>Channel</FieldLabel>
                <Select value={channel} onValueChange={(v) => setChannel(v as "nce" | "direct")} items={[{ value: "nce", label: "NCE auction" }, { value: "direct", label: "Direct sale" }]}>
                  <SelectTrigger className="h-10 w-full data-[size=default]:h-10">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nce">NCE auction</SelectItem>
                    <SelectItem value="direct">Direct sale</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field>
              <FieldLabel>Buyer (licensed dealer)</FieldLabel>
              <Select value={buyer} onValueChange={(v) => setBuyer(String(v))} items={[...buyers.map((b) => ({ value: b.id, label: `${b.name} · on Mizizi` })), { value: "other", label: "Another buyer" }]}>
                <SelectTrigger className="h-10 w-full data-[size=default]:h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {buyers.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name} · on Mizizi
                    </SelectItem>
                  ))}
                  <SelectItem value="other">Another buyer</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {buyer === "other" ? (
              <Field>
                <FieldLabel htmlFor="buyerName">Buyer name</FieldLabel>
                <Input id="buyerName" name="buyerName" required className="h-10" />
              </Field>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="kg">Kg</FieldLabel>
                <Input id="kg" name="kg" inputMode="decimal" required defaultValue={left || undefined} className="h-10 font-mono" />
              </Field>
              <Field>
                <FieldLabel htmlFor="price">USD per kg</FieldLabel>
                <Input id="price" name="price" inputMode="decimal" required placeholder="6.10" className="h-10 font-mono" />
              </Field>
              <Field>
                <FieldLabel htmlFor="on">Date</FieldLabel>
                <Input id="on" name="on" type="date" required defaultValue={today()} className="h-10" />
              </Field>
            </div>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner /> : null}
              Record sale
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Prepare the payout run once every grade is sold. Sends nothing: the committee approves first. */
export function PrepareRunDialog({ lotId, lotCode, saleValueUsd, members }: { lotId: string; lotCode: string; saleValueUsd: number; members: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" className="h-8" />}>
        <Plus /> Prepare payout run
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            const n = (k: string) => Number(String(fd.get(k) ?? "").trim());
            start(async () => {
              const r = await preparePayoutAction({ lotId, usdToKes: n("fx"), millingMarketingPct: n("milling"), levyPct: n("levy"), premiumUsdPerKg: n("premium"), premiumFarmerSharePct: n("share") });
              if (!r.ok) return void toast.error(r.error);
              toast.success(`Payout run ${r.code} prepared`, { description: `${r.lines} members. It needs 3 committee approvals before anything is sent.`, action: { label: "Open run", onClick: () => router.push(`/coop/payouts/${r.id}`) } });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Prepare the payout for {lotCode}</DialogTitle>
            <DialogDescription>
              Sales of {saleValueUsd.toLocaleString("en-KE", { style: "currency", currency: "USD", maximumFractionDigits: 0 })} are shared among {members} members pro-rata by the cherry each delivered. Every member&apos;s statement shows these deductions.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="fx">KES per USD</FieldLabel>
                <Input id="fx" name="fx" inputMode="decimal" required defaultValue="129.2" className="h-10 font-mono" />
              </Field>
              <Field>
                <FieldLabel htmlFor="milling">Milling & marketing %</FieldLabel>
                <Input id="milling" name="milling" inputMode="decimal" required defaultValue="8" className="h-10 font-mono" />
              </Field>
              <Field>
                <FieldLabel htmlFor="levy">Levy %</FieldLabel>
                <Input id="levy" name="levy" inputMode="decimal" required defaultValue="4" className="h-10 font-mono" />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="premium">Traceability premium (USD/kg)</FieldLabel>
                <Input id="premium" name="premium" inputMode="decimal" required defaultValue="0.25" className="h-10 font-mono" />
                <FieldDescription>0 if buyers paid no premium</FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="share">Farmers&apos; share of premium %</FieldLabel>
                <Input id="share" name="share" inputMode="decimal" required defaultValue="60" className="h-10 font-mono" />
                <FieldDescription>at least 50%</FieldDescription>
              </Field>
            </div>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner /> : null}
              Prepare run
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
