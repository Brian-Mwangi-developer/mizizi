"use client";

import { Check, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Status } from "@/components/app/parts";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { approvePayoutAction, sendPayoutAction } from "@/lib/actions/coop";

export function PayoutActions({ runId, status, iApproved, approvals, needed }: { runId: string; status: string; iApproved: boolean; approvals: number; needed: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  if (status === "paid") return <Status tone="ok">Paid</Status>;
  if (status === "approved")
    return (
      <AlertDialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <AlertDialogTrigger render={<Button className="h-10 px-4" disabled={pending} />}>
          {pending ? <Spinner /> : <Send />} Send by M-Pesa
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send this payout?</AlertDialogTitle>
            <AlertDialogDescription>Every member is paid by M-Pesa and gets an SMS statement. M-Pesa isn&apos;t connected in this build, so payments run in sandbox mode with sandbox references.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await sendPayoutAction(runId);
                  if (!r.ok) return void toast.error(r.error);
                  setOpen(false);
                  toast.success(`Paid ${r.sent} members (sandbox)`, { description: r.held ? `${r.held} held for a number check. SMS statements are in the outbox.` : "SMS statements are in the outbox." });
                  router.refresh();
                })
              }
            >
              {pending ? <Spinner /> : null}
              {pending ? "Sending" : "Send payout"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    );
  if (iApproved) return <Status tone="ok">You approved · {approvals} of {needed}</Status>;
  return (
    <Button
      className="h-10 px-4"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await approvePayoutAction(runId);
          if (!r.ok) return void toast.error(r.error);
          toast.success(r.approvals >= r.needed ? "Approved. The run is ready to send." : `Approved · ${r.approvals} of ${r.needed}`);
          router.refresh();
        })
      }
    >
      {pending ? <Spinner /> : <Check />} Approve ({approvals} of {needed})
    </Button>
  );
}
