"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { approveForDemoAction } from "@/lib/actions/apply";
import { authClient } from "@/lib/auth-client";

export function PendingActions({ showDemoApprove }: { showDemoApprove: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" className="h-10" onClick={() => router.refresh()}>
          Check again
        </Button>
        <Button
          variant="ghost"
          className="h-10"
          onClick={async () => {
            await authClient.signOut();
            router.push("/sign-in");
          }}
        >
          Sign out
        </Button>
      </div>
      {showDemoApprove ? (
        <div className="rounded-[14px] border border-dashed p-4">
          <p className="text-sm font-semibold">Local testing only</p>
          <p className="mt-1 text-[13px] text-muted-foreground">In production, a reviewer approves organisations in the admin review queue after checking the licence. Here you can approve yourself to continue testing.</p>
          <Button
            className="mt-3 h-9"
            variant="secondary"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await approveForDemoAction();
                if (!r.ok) return void toast.error(r.error);
                toast.success("Approved for local testing");
                router.push("/go");
                router.refresh();
              })
            }
          >
            Approve as reviewer
          </Button>
        </div>
      ) : null}
    </div>
  );
}
