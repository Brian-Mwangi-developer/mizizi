"use client";

import { Satellite } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { runSatelliteCheckAction } from "@/lib/actions/coop";

/** Runs the Whisp satellite check on one plot, or on every mapped plot that isn't clear yet. */
export function SatelliteCheckButton({ plotIds, all, ready, label = "Run satellite check", size = "default", onDone }: { plotIds?: string[]; all?: boolean; ready: boolean; label?: string; size?: "default" | "sm"; onDone?: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      className={size === "sm" ? "h-8" : "h-10 px-4"}
      disabled={pending || !ready}
      title={ready ? "Checks the plot against the EU 2020 forest map and forest-loss data since 2021" : "Add WHISP_API_KEY to connect the satellite check"}
      onClick={() =>
        start(async () => {
          toast.info("Checking satellite data", { description: "Comparing plots with the EU 2020 forest map and forest loss since 2021. This can take up to a minute." });
          const r = await runSatelliteCheckAction({ plotIds, all });
          if (!r.ok) return void toast.error(r.error);
          const parts = [r.clear && `${r.clear} clear`, r.recheck && `${r.recheck} need review`, r.flagged && `${r.flagged} flagged`].filter(Boolean).join(" · ");
          toast.success(`Checked ${r.checked} plot${r.checked === 1 ? "" : "s"}`, { description: `${parts}. Results are saved with each plot as evidence.` });
          onDone?.();
          router.refresh();
        })
      }
    >
      {pending ? <Spinner /> : <Satellite />} {pending ? "Checking" : label}
    </Button>
  );
}
