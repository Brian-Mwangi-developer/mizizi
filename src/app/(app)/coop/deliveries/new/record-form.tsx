"use client";

import { Check, CloudOff, MessageSquareText, RefreshCw, Search } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { Status } from "@/components/app/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { recordDeliveryAction, searchMembersAction } from "@/lib/actions/coop";
import { cn } from "cn";

type Member = Awaited<ReturnType<typeof searchMembersAction>>[number];
type Queued = { farmerId: string; plotId: string; kgCherry: number; quality: "ripe" | "some_green" | "over_ripe" | "rejected"; label: string; at: number };

const QUEUE_KEY = "mizizi:delivery-queue";
const readQueue = (): Queued[] => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
  } catch {
    return [];
  }
};
const writeQueue = (q: Queued[]) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  } catch {
    /* storage blocked: keep going without the offline queue */
  }
};

const subscribeOnline = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

const QUALITY = [
  ["ripe", "Ripe red"],
  ["some_green", "Some green"],
  ["over_ripe", "Over-ripe"],
  ["rejected", "Rejected"],
] as const;

export function RecordForm() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Member[]>([]);
  const [searching, setSearching] = useState(false);
  const [member, setMember] = useState<Member | null>(null);
  const [plotId, setPlotId] = useState<string | null>(null);
  const [quality, setQuality] = useState<Queued["quality"]>("ripe");
  const [kgText, setKgText] = useState("");
  const [lastSms, setLastSms] = useState<string | null>(null);
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [pending, start] = useTransition();
  const kgRef = useRef<HTMLInputElement>(null);

  // Deliveries saved offline live in this browser's storage; read them once after hydration.
  useEffect(() => {
    const saved = readQueue();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing from localStorage, an external store, once on mount
    if (saved.length) setQueue(saved);
  }, []);

  // Search members as the clerk types a name or member number.
  const searchable = q.trim().length >= 2 && !member;
  useEffect(() => {
    if (!searchable) return;
    let live = true;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await searchMembersAction(q);
        if (live) setResults(r);
      } finally {
        if (live) setSearching(false);
      }
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, searchable]);
  const shownResults = searchable ? results : [];

  // When the connection returns, send anything saved while offline.
  useEffect(() => {
    if (!online || !queue.length) return;
    let cancelled = false;
    (async () => {
      const left: Queued[] = [];
      let sent = 0;
      for (const item of queue) {
        const r = await recordDeliveryAction(item).catch(() => ({ ok: false as const, error: "offline" }));
        if (r.ok) sent++;
        else left.push(item);
      }
      if (cancelled) return;
      writeQueue(left);
      setQueue(left);
      if (sent) toast.success(`Synced ${sent} saved deliver${sent === 1 ? "y" : "ies"}`, { description: "Receipts have gone out by SMS." });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const plot = member?.plots.find((p) => p.id === plotId);
  const kgValue = Number(kgText.replace(",", "."));
  const canSave = !!member && !!plotId && kgValue > 0;

  function reset() {
    setMember(null);
    setPlotId(null);
    setQ("");
    setKgText("");
    setQuality("ripe");
  }

  function save() {
    if (!member || !plotId || !(kgValue > 0)) return;
    const item: Queued = { farmerId: member.id, plotId, kgCherry: kgValue, quality, label: `${member.name} · ${kgValue} kg`, at: Date.now() };
    if (!navigator.onLine) {
      const next = [...readQueue(), item];
      writeQueue(next);
      setQueue(next);
      toast.info("Saved on this browser", { description: "No connection. It will sync and send the SMS receipt when you're back online." });
      reset();
      return;
    }
    start(async () => {
      const r = await recordDeliveryAction(item);
      if (!r.ok) return void toast.error(r.error);
      setLastSms(r.sms);
      toast.success(`Saved · receipt ${r.receiptNo}`, { description: `${member.name}, ${kgValue} kg. SMS receipt queued for sending.` });
      reset();
    });
  }

  return (
    <div className="space-y-5">
      {!online || queue.length ? (
        <div className={cn("flex items-center gap-3 rounded-xl px-4 py-3 text-sm", online ? "bg-info-soft text-info" : "bg-warn-soft text-warn")}>
          {online ? <RefreshCw className="size-4" /> : <CloudOff className="size-4" />}
          <span className="flex-1 font-medium">{online ? `Syncing ${queue.length} saved deliver${queue.length === 1 ? "y" : "ies"}…` : `Offline. ${queue.length} deliver${queue.length === 1 ? "y" : "ies"} saved on this browser; they'll sync when the connection returns.`}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <section className="rounded-[14px] border bg-card p-5">
            <p className="mb-3 text-[11.5px] font-semibold tracking-[0.1em] text-faint uppercase">1 · Member</p>
            {member ? (
              <div className="flex items-center gap-3 rounded-xl bg-soft p-3.5">
                <span className="grid size-10 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{member.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{member.name}</p>
                  <p className="text-[13px] text-muted-foreground">
                    <span className="font-mono">{member.memberNo}</span> · {member.factory} · {member.phone}
                  </p>
                </div>
                {member.consent ? <Status tone="ok">Consent on file</Status> : <Status tone="warn">No consent yet</Status>}
                <Button variant="ghost" size="sm" onClick={reset}>
                  Change
                </Button>
              </div>
            ) : (
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-faint" />
                <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Member number or name, e.g. GK-04127" className="h-12 pl-10 font-mono text-[15px]" aria-label="Search member" />
                {searching ? <Spinner className="absolute top-1/2 right-3.5 -translate-y-1/2" /> : null}
                {shownResults.length ? (
                  <ul className="mt-2 divide-y overflow-hidden rounded-xl border">
                    {shownResults.map((m) => (
                      <li key={m.id}>
                        <button
                          type="button"
                          className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted"
                          onClick={() => {
                            setMember(m);
                            setPlotId(m.plots.length === 1 ? m.plots[0].id : null);
                          }}
                        >
                          <span className="flex-1">
                            <span className="block font-medium">{m.name}</span>
                            <span className="block text-[13px] text-muted-foreground">
                              <span className="font-mono">{m.memberNo}</span> · {m.factory} · {m.plots.length} plot{m.plots.length === 1 ? "" : "s"}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : q.trim().length >= 2 && !searching ? (
                  <p className="mt-2 text-sm text-muted-foreground">No member matches “{q}”.</p>
                ) : null}
              </div>
            )}
          </section>

          <section className={cn("rounded-[14px] border bg-card p-5", !member && "opacity-50")}>
            <p className="mb-3 text-[11.5px] font-semibold tracking-[0.1em] text-faint uppercase">2 · Plot the cherry came from</p>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Plot">
              {(member?.plots ?? []).map((p) => {
                const sel = p.id === plotId;
                return (
                  <button key={p.id} type="button" role="radio" aria-checked={sel} onClick={() => setPlotId(p.id)} className={cn("rounded-xl border p-4 text-left", sel ? "border-primary bg-soft ring-1 ring-primary" : "hover:bg-muted")}>
                    <span className="flex items-center justify-between">
                      <span className="font-mono text-sm font-semibold">{p.code}</span>
                      {sel ? <Check className="size-4 text-primary" /> : null}
                    </span>
                    <span className="mt-1 block text-[13px] text-muted-foreground">
                      {p.name} · {p.areaHa} ha
                    </span>
                    <span className="mt-2 block">
                      {p.geometryType === "none" ? <Status tone="warn">Not mapped</Status> : p.checkStatus === "clear" ? <Status tone="ok">Verified</Status> : p.checkStatus === "unchecked" ? <Status tone="neutral">Not checked</Status> : <Status tone="warn">Re-check due</Status>}
                    </span>
                  </button>
                );
              })}
              {!member ? <p className="text-sm text-muted-foreground">Choose a member first.</p> : null}
            </div>
            {plot && plot.geometryType === "none" ? <p className="mt-3 text-[13px] text-warn">You can still record this delivery. Lots containing it can&apos;t go into an EU evidence pack until the plot is mapped.</p> : null}
          </section>

          <section className="rounded-[14px] border bg-card p-5">
            <p className="mb-3 text-[11.5px] font-semibold tracking-[0.1em] text-faint uppercase">3 · Quality</p>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Quality">
              {QUALITY.map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={quality === k} onClick={() => setQuality(k)} className={cn("h-10 rounded-full px-4 text-sm font-medium", quality === k ? "bg-foreground text-background" : "border bg-card text-muted-foreground hover:bg-muted")}>
                  {l}
                </button>
              ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="rounded-[14px] border bg-card p-5 lg:sticky lg:top-20">
            <p className="mb-3 text-[11.5px] font-semibold tracking-[0.1em] text-faint uppercase">4 · Weight</p>
            <label className="block rounded-xl bg-muted px-4 py-5 text-center" htmlFor="kg">
              <span className="sr-only">Kilograms of cherry</span>
              <input id="kg" ref={kgRef} inputMode="decimal" value={kgText} onChange={(e) => setKgText(e.target.value.replace(/[^\d.,]/g, ""))} placeholder="0.0" className="w-full bg-transparent text-center font-heading text-[52px] leading-none font-bold tracking-[-0.04em] tabular outline-none placeholder:text-faint" />
              <span className="mt-1 block text-sm font-medium text-muted-foreground">kg cherry</span>
            </label>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => (
                <button
                  key={k}
                  type="button"
                  className="h-12 rounded-xl border bg-card font-heading text-xl font-semibold hover:bg-muted active:translate-y-px"
                  onClick={() => setKgText((t) => (k === "⌫" ? t.slice(0, -1) : k === "." && t.includes(".") ? t : (t + k).slice(0, 6)))}
                  aria-label={k === "⌫" ? "Delete" : k}
                >
                  {k}
                </button>
              ))}
            </div>
            <Button className="mt-4 h-12 w-full text-[15px]" disabled={!canSave || pending} onClick={save}>
              {pending ? <Spinner /> : <Check />}
              Save and send SMS receipt
            </Button>
            <p className="mt-3 text-xs text-muted-foreground">Saved deliveries can&apos;t be edited. Mistakes are fixed with a linked correction.</p>
          </section>
          {lastSms ? (
            <section className="rounded-[14px] border bg-card p-5">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <MessageSquareText className="size-4 text-primary" /> SMS sent to the member
              </p>
              <p className="mt-2 rounded-lg bg-muted p-3 font-mono text-[12.5px] leading-relaxed">{lastSms}</p>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
