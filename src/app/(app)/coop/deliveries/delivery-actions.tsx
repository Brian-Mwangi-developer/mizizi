"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { correctDeliveryAction, poolLotAction } from "@/lib/actions/coop";

export function PoolButton({ factoryId, factory, count }: { factoryId: string; factory: string; count: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      className="h-9"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await poolLotAction(factoryId);
          if (!r.ok) return void toast.error(r.error);
          toast.success(`Pooled ${count} deliveries into ${r.code}`, { description: `${factory}. Weigh the parchment when it's dry.`, action: { label: "Open lot", onClick: () => router.push(`/coop/lots/${r.lotId}`) } });
          router.refresh();
        })
      }
    >
      {pending ? <Spinner /> : null}
      Pool into a parchment lot
    </Button>
  );
}

export function CorrectButton({ deliveryId, receiptNo, kgCherry }: { deliveryId: string; receiptNo: string; kgCherry: number }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="h-7 text-muted-foreground" />}>Correct</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fd = new FormData(e.currentTarget);
            start(async () => {
              const r = await correctDeliveryAction({ deliveryId, kgDelta: Number(String(fd.get("delta")).replace("−", "-")), note: String(fd.get("note")) });
              if (!r.ok) return void toast.error(r.error);
              toast.success("Correction recorded", { description: `Linked to ${receiptNo}. The original stays in the audit trail.` });
              setOpen(false);
              router.refresh();
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>Correct {receiptNo}</DialogTitle>
            <DialogDescription>Recorded weight {kgCherry} kg. The original isn&apos;t changed; a correction entry is added and points to it.</DialogDescription>
          </DialogHeader>
          <FieldGroup className="my-5">
            <Field>
              <FieldLabel htmlFor="delta">Change in kg</FieldLabel>
              <Input id="delta" name="delta" inputMode="decimal" placeholder="-2.5" required className="h-10 font-mono" />
              <FieldDescription>Negative to reduce, positive to add.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="note">What was wrong</FieldLabel>
              <Textarea id="note" name="note" required placeholder="Scale tare not applied" />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <Spinner /> : null}
              Add correction
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
