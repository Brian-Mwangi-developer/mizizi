"use client";

import { Check, Ship, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { applyAction } from "@/lib/actions/apply";
import { authClient } from "@/lib/auth-client";
import { cn } from "cn";

const COUNTIES = ["Nyeri", "Kirinyaga", "Murang'a", "Kiambu", "Embu", "Meru", "Tharaka Nithi", "Machakos", "Kisii", "Nyamira", "Bungoma", "Trans Nzoia", "Nakuru", "Nairobi", "Mombasa"];
const LICENCES = {
  cooperative: ["Grower and pulping station licence", "Grower licence", "Cooperative union (multiple licences)"],
  exporter: ["Coffee dealer licence", "Dealer and roaster licence"],
};

type Kind = "cooperative" | "exporter";
type Form = { kind: Kind; orgName: string; registrationNo: string; county: string; licenceType: string; licenceNo: string; name: string; email: string; password: string };

export function ApplyForm() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<{ field?: string; error: string } | null>(null);
  const [f, setF] = useState<Form>({ kind: "cooperative", orgName: "", registrationNo: "", county: "Nyeri", licenceType: LICENCES.cooperative[0], licenceNo: "", name: "", email: "", password: "" });
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((s) => ({ ...s, [k]: v }));
  const fieldErr = (k: keyof Form) => (err?.field === k ? err.error : null);

  function next() {
    setErr(null);
    if (step === 2) {
      for (const [k, label] of [["orgName", "Use the registered name"], ["registrationNo", "Enter the registration number"], ["licenceNo", "Enter the licence number"]] as const)
        if (f[k].trim().length < 2) return setErr({ field: k, error: label });
    }
    setStep((s) => s + 1);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    start(async () => {
      const res = await applyAction(f);
      if (!res.ok) {
        setErr({ field: res.field, error: res.error });
        if (res.field && ["orgName", "registrationNo", "licenceNo", "county", "licenceType"].includes(res.field)) setStep(2);
        toast.error(res.error);
        return;
      }
      await authClient.signIn.email({ email: f.email, password: f.password });
      toast.success("Application received", { description: "We'll review your licence and let you know." });
      router.push("/pending");
      router.refresh();
    });
  }

  return (
    <div className="space-y-7">
      <div className="space-y-3">
        <div className="flex gap-1.5" aria-hidden>
          {[1, 2, 3].map((i) => (
            <span key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-primary" : "bg-border")} />
          ))}
        </div>
        <p className="text-[11.5px] font-semibold tracking-[0.1em] text-primary uppercase">Step {step} of 3</p>
        <h1 className="font-heading text-[30px] leading-tight font-bold tracking-[-0.035em]">
          {step === 1 ? "What kind of organisation?" : step === 2 ? "Organisation and licence" : "Your admin account"}
        </h1>
        <p className="text-[15px] text-muted-foreground">
          {step === 1 ? "Mizizi Trace is for cooperatives and licensed exporters. Farmers never need an account." : step === 2 ? "We check this against your Coffee Act licence before any farmer data is visible." : "You'll invite clerks, managers and committee members once approved."}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-6" noValidate>
        {step === 1 ? (
          <div role="radiogroup" aria-label="Organisation type" className="space-y-3">
            {(
              [
                { k: "cooperative", icon: Users, t: "Cooperative or society", d: "Owns members' coffee until it is sold.", b: ["Record deliveries against plots", "Pool, mill and sell lots", "M-Pesa payouts and SMS statements"] },
                { k: "exporter", icon: Ship, t: "Licensed exporter", d: "Buys at the NCE or directly and ships to the EU.", b: ["Trace any lot to its plots", "EUDR evidence pack per shipment", "Share packs with EU importers"] },
              ] as const
            ).map((o) => {
              const sel = f.kind === o.k;
              return (
                <button
                  type="button"
                  role="radio"
                  aria-checked={sel}
                  key={o.k}
                  onClick={() => {
                    set("kind", o.k);
                    set("licenceType", LICENCES[o.k][0]);
                  }}
                  className={cn("w-full rounded-[14px] border p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/40", sel ? "border-primary bg-soft ring-1 ring-primary" : "bg-card hover:bg-muted")}
                >
                  <span className="flex items-start gap-3.5">
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", sel ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                      <o.icon className="size-5" />
                    </span>
                    <span className="flex-1">
                      <span className="block text-[15px] font-semibold">{o.t}</span>
                      <span className="block text-[13.5px] text-muted-foreground">{o.d}</span>
                      <span className="mt-2.5 block space-y-1">
                        {o.b.map((b) => (
                          <span key={b} className="flex items-center gap-2 text-[13px] text-muted-foreground">
                            <Check className={cn("size-3.5", sel ? "text-primary" : "text-faint")} />
                            {b}
                          </span>
                        ))}
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
            <p className="text-[13px] text-faint">Millers, marketing agents and EU importers don&apos;t need accounts: cooperatives enter outturn statements, and importers get a secure link.</p>
          </div>
        ) : null}

        {step === 2 ? (
          <FieldGroup>
            <Field data-invalid={!!fieldErr("orgName")}>
              <FieldLabel htmlFor="orgName">Registered name</FieldLabel>
              <Input id="orgName" value={f.orgName} onChange={(e) => set("orgName", e.target.value)} placeholder={f.kind === "cooperative" ? "Gikanda Farmers Co-operative Society" : "Kahawa Export Ltd"} className="h-11" aria-invalid={!!fieldErr("orgName")} />
              <FieldError>{fieldErr("orgName")}</FieldError>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={!!fieldErr("registrationNo")}>
                <FieldLabel htmlFor="reg">Registration no.</FieldLabel>
                <Input id="reg" value={f.registrationNo} onChange={(e) => set("registrationNo", e.target.value)} placeholder="CS/4471" className="h-11 font-mono" aria-invalid={!!fieldErr("registrationNo")} />
                <FieldError>{fieldErr("registrationNo")}</FieldError>
              </Field>
              <Field>
                <FieldLabel>County</FieldLabel>
                <Select value={f.county} onValueChange={(v) => set("county", String(v))}>
                  <SelectTrigger className="h-11 w-full data-[size=default]:h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {COUNTIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            </div>
            <Field>
              <FieldLabel>Coffee Act licence</FieldLabel>
              <Select value={f.licenceType} onValueChange={(v) => set("licenceType", String(v))}>
                <SelectTrigger className="h-11 w-full data-[size=default]:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LICENCES[f.kind].map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field data-invalid={!!fieldErr("licenceNo")}>
              <FieldLabel htmlFor="lic">Licence number</FieldLabel>
              <Input id="lic" value={f.licenceNo} onChange={(e) => set("licenceNo", e.target.value)} className="h-11 font-mono" aria-invalid={!!fieldErr("licenceNo")} />
              <FieldDescription>As printed on the licence. We verify it before approval.</FieldDescription>
              <FieldError>{fieldErr("licenceNo")}</FieldError>
            </Field>
          </FieldGroup>
        ) : null}

        {step === 3 ? (
          <FieldGroup>
            <Field data-invalid={!!fieldErr("name")}>
              <FieldLabel htmlFor="name">Full name</FieldLabel>
              <Input id="name" autoComplete="name" value={f.name} onChange={(e) => set("name", e.target.value)} className="h-11" aria-invalid={!!fieldErr("name")} />
              <FieldError>{fieldErr("name")}</FieldError>
            </Field>
            <Field data-invalid={!!fieldErr("email")}>
              <FieldLabel htmlFor="email">Work email</FieldLabel>
              <Input id="email" type="email" autoComplete="email" value={f.email} onChange={(e) => set("email", e.target.value)} className="h-11" aria-invalid={!!fieldErr("email")} />
              <FieldError>{fieldErr("email")}</FieldError>
            </Field>
            <Field data-invalid={!!fieldErr("password")}>
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Input id="password" type="password" autoComplete="new-password" value={f.password} onChange={(e) => set("password", e.target.value)} className="h-11" aria-invalid={!!fieldErr("password")} />
              <FieldDescription>At least 10 characters.</FieldDescription>
              <FieldError>{fieldErr("password")}</FieldError>
            </Field>
          </FieldGroup>
        ) : null}

        {err && !err.field ? <p className="text-sm text-destructive">{err.error}</p> : null}

        <div className="flex gap-3">
          {step > 1 ? (
            <Button type="button" variant="outline" className="h-11 px-5" onClick={() => setStep((s) => s - 1)} disabled={pending}>
              Back
            </Button>
          ) : null}
          {step < 3 ? (
            <Button key="continue" type="button" className="h-11 flex-1" onClick={next}>
              Continue
            </Button>
          ) : (
            <Button key="submit" type="submit" className="h-11 flex-1" disabled={pending}>
              {pending ? <Spinner /> : null}
              {pending ? "Submitting" : "Submit application"}
            </Button>
          )}
        </div>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        Already approved?{" "}
        <Link href="/sign-in" className="font-semibold text-primary underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
