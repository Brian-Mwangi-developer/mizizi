"use client";

import { Copy, FilePlus2, Printer, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/app/parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Spinner } from "@/components/ui/spinner";
import { newVersionAction, sendSignCodeAction, signAndGenerateAction } from "@/lib/actions/exporter";

export function SignPanel({ packId, ready, blocker }: { packId: string; ready: boolean; blocker: string | null }) {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Panel eyebrow="Generate & sign" title={ready ? "Ready to generate" : "Can't sign yet"}>
      {!ready ? (
        <p className="rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">▲ {blocker}. Ask the cooperative to fix it, or remove that lot from the shipment.</p>
      ) : (
        <div className="space-y-4">
          <label className="flex items-start gap-3 rounded-xl border p-3 text-[13px] text-muted-foreground">
            <Checkbox checked={confirm} onCheckedChange={(v) => setConfirm(!!v)} className="mt-0.5" />
            <span>I confirm this information is accurate to the best of my company&apos;s knowledge. The EU operator remains responsible for its own due diligence and DDS.</span>
          </label>
          {!sent ? (
            <Button
              variant="outline"
              className="h-10 w-full"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await sendSignCodeAction(packId);
                  if (!r.ok) return void toast.error(r.error);
                  setSent(true);
                  toast.info("Signing code sent", { description: r.devCode ? `Shown here in local builds. Your code is ${r.devCode}.` : "Check your phone." , duration: 15000 });
                })
              }
            >
              {pending ? <Spinner /> : null}
              Send me a signing code
            </Button>
          ) : (
            <Field>
              <FieldLabel>6-digit signing code</FieldLabel>
              <InputOTP maxLength={6} value={code} onChange={setCode} containerClassName="justify-between">
                <InputOTPGroup>
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <InputOTPSlot key={i} index={i} className="size-11 font-mono text-lg" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </Field>
          )}
          <Button
            className="h-11 w-full"
            disabled={!sent || code.length !== 6 || !confirm || pending}
            onClick={() =>
              start(async () => {
                const r = await signAndGenerateAction({ packId, code, confirm });
                if (!r.ok) return void toast.error(r.error, { duration: 10000 });
                toast.success("Pack generated and signed", { description: `Verification code ${r.verifyCode}. Share the link with the EU operator.` });
                router.refresh();
              })
            }
          >
            {pending ? <Spinner /> : <ShieldCheck />}
            Generate & sign
          </Button>
        </div>
      )}
    </Panel>
  );
}

export function NewVersionButton({ packId }: { packId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      className="h-10"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await newVersionAction(packId);
          if (!r.ok) return void toast.error(r.error);
          toast.success("New version started", { description: "Sign it to replace this one. This version will then show as superseded." });
          router.push(`/exporter/packs/${r.id}`);
        })
      }
    >
      {pending ? <Spinner /> : <FilePlus2 />} New version
    </Button>
  );
}

export function CopyLink({ url }: { url: string }) {
  return (
    <div className="flex gap-2">
      <Input readOnly value={url} className="h-9 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} aria-label="Share link" />
      <Button
        variant="outline"
        size="icon"
        className="size-9 shrink-0"
        aria-label="Copy link"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            toast.success("Link copied");
          } catch {
            toast.error("Couldn't copy. Select the link and copy it.");
          }
        }}
      >
        <Copy />
      </Button>
    </div>
  );
}

type PrintLabel = { code: string; kg: number };

export function PrintLabelsButton({ labels, verifyCode, packCode, version, qr }: { labels: PrintLabel[]; verifyCode: string; packCode: string; version: number; qr: string | null }) {
  const kg = (n: number) => `${n.toLocaleString("en-GB", { maximumFractionDigits: 1 })} kg`;
  return (
    <>
      <Button variant="outline" className="h-9" disabled={!qr || !labels.length} onClick={() => window.print()}>
        <Printer /> Print 40×50 labels
      </Button>
      {qr ? (
        <div className="print-labels-sheet" aria-hidden>
          {labels.map((label, i) => (
            <article className="print-label" key={`${label.code}-${i}`}>
              <div className="print-label-head"><span>MIZIZI</span><span>SCAN TO VERIFY</span></div>
              <div className="print-label-code">{label.code}</div>
              <div className="print-label-qr" style={{ backgroundImage: `url("${qr}")`, backgroundSize: "contain", backgroundPosition: "center", backgroundRepeat: "no-repeat" }} />
              <div className="print-label-code-line">{verifyCode}</div>
              <div className="print-label-foot">{packCode} v{version} · {kg(label.kg)} · /verify</div>
            </article>
          ))}
        </div>
      ) : null}
    </>
  );
}
