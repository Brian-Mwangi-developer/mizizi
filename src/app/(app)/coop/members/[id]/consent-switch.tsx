"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { setConsentAction } from "@/lib/actions/coop";

export function ConsentSwitch({ farmerId, initial, disabled }: { farmerId: string; initial: boolean; disabled?: boolean }) {
  const router = useRouter();
  const [on, setOn] = useState(initial);
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-3">
      <Switch
        id="consent"
        checked={on}
        disabled={disabled || pending}
        onCheckedChange={(v) =>
          start(async () => {
            const r = await setConsentAction({ farmerId, plotSharing: v });
            if (!r.ok) return void toast.error(r.error);
            setOn(v);
            toast.success(v ? "Consent recorded" : "Consent withdrawal recorded", { description: v ? "This member's plots can be included in EU evidence packs." : "Lots with this member's plots will be blocked from new evidence packs." });
            router.refresh();
          })
        }
      />
      <Label htmlFor="consent">{on ? "✓ Shares plot location with buyers" : "Not sharing plot location"}</Label>
    </div>
  );
}
