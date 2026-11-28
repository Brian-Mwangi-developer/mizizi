import type { LotSummary } from "@/lib/data/coop";
import { Status } from "./parts";

export function StageStatus({ status }: { status: LotSummary["status"] }) {
  const m = {
    collecting: ["neutral", "Collecting"],
    drying: ["neutral", "Drying"],
    at_mill: ["info", "At dry mill"],
    milled: ["info", "Outturn entered"],
    sold: ["ok", "Sold"],
  } as const;
  const [tone, label] = m[status];
  return <Status tone={tone}>{label}</Status>;
}

export function MassStatus({ lot }: { lot: Pick<LotSummary, "parchmentKg" | "mass"> }) {
  if (lot.parchmentKg == null) return <Status tone="neutral" plain>Not weighed</Status>;
  return lot.mass.ok ? <Status tone="ok" plain>Reconciled</Status> : <Status tone="err" plain>{lot.mass.label}</Status>;
}

export function EvidenceStatus({ lot }: { lot: Pick<LotSummary, "readiness" | "farmers"> }) {
  if (!lot.farmers) return <Status tone="neutral">Collecting</Status>;
  if (lot.readiness.ready) return <Status tone="ok">EUDR ready</Status>;
  return <Status tone="warn">{lot.readiness.blockers[0]}</Status>;
}
