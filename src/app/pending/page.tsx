import { Check, Clock, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Logo } from "@/components/app/logo";
import { Skeleton } from "@/components/ui/skeleton";
import { BRAND } from "@/lib/brand";
import { getContext, homeFor } from "@/lib/session";
import { PendingActions } from "./pending-actions";

export const metadata: Metadata = { title: "Application under review" };
export const instant = false;

export default function PendingPage() {
  return (
    <div className="flex min-h-svh flex-col items-center bg-background px-5 py-10">
      <Link href="/" className="mb-10 flex items-center gap-2">
        <Logo className="size-7" />
        <span className="font-heading text-lg font-bold">{BRAND.name}</span>
      </Link>
      <div className="w-full max-w-[520px]">
        <Suspense fallback={<Skeleton className="h-96 w-full" />}>
          <Body />
        </Suspense>
      </div>
    </div>
  );
}

async function Body() {
  const ctx = await getContext();
  if (!ctx) redirect("/sign-in?expired=1");
  if (ctx.org.status === "approved") redirect(homeFor(ctx.org.kind));
  const steps = [
    { done: true, icon: Check, t: "Organisation details", d: `${ctx.org.registrationNo ?? "Registration on file"} · ${ctx.org.county ?? ""} County` },
    { done: true, icon: Check, t: "Coffee Act licence", d: `${ctx.org.licenceType ?? "Licence"}${ctx.org.licenceNo ? ` · ${ctx.org.licenceNo}` : ""}` },
    { done: false, icon: Clock, t: `${BRAND.name} review`, d: "Usually within 2 working days" },
    { done: false, icon: Users, t: ctx.org.kind === "cooperative" ? "Invite staff and import members" : "Invite your compliance team", d: "Unlocked after approval" },
  ];
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <p className="text-[11.5px] font-semibold tracking-[0.1em] text-primary uppercase">Application received</p>
        <h1 className="font-heading text-[30px] leading-tight font-bold tracking-[-0.035em]">We&apos;re checking your licence</h1>
        <p className="text-[15px] text-muted-foreground">
          {ctx.org.name} · {ctx.org.kind === "cooperative" ? "Cooperative" : "Licensed exporter"}. Nothing about farmers is visible until you&apos;re approved.
        </p>
      </div>
      <ol className="divide-y rounded-[14px] border bg-card">
        {steps.map((s) => (
          <li key={s.t} className="flex items-center gap-3.5 px-5 py-4">
            <span className={s.done ? "grid size-8 place-items-center rounded-full bg-ok-soft text-ok" : "grid size-8 place-items-center rounded-full bg-muted text-muted-foreground"}>
              <s.icon className="size-4" />
            </span>
            <span className="flex-1">
              <span className="block text-sm font-semibold">{s.t}</span>
              <span className="block text-[13px] text-muted-foreground">{s.d}</span>
            </span>
            <span className="text-[12.5px] text-muted-foreground">{s.done ? "✓ Done" : "◷ Waiting"}</span>
          </li>
        ))}
      </ol>
      <PendingActions showDemoApprove={process.env.NODE_ENV !== "production"} />
    </div>
  );
}
