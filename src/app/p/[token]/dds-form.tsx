"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { reportDdsAction } from "@/lib/actions/exporter";

export function DdsForm({ token }: { token: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const ref = String(new FormData(e.currentTarget).get("ref"));
        start(async () => {
          const r = await reportDdsAction({ token, ddsRef: ref });
          if (!r.ok) return void toast.error(r.error);
          toast.success("Thank you. The exporter and cooperatives can now see the DDS is filed.");
          router.refresh();
        });
      }}
    >
      <p className="text-[13px] text-muted-foreground">Optional. It lets the exporter and the cooperatives close the loop on this shipment.</p>
      <div className="flex gap-2">
        <Input name="ref" required placeholder="DDS reference number" className="h-10 font-mono" aria-label="DDS reference number" />
        <Button type="submit" className="h-10" disabled={pending}>
          {pending ? <Spinner /> : null}
          Send
        </Button>
      </div>
    </form>
  );
}
