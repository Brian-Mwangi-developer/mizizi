import { AlertTriangle, Check, CircleDashed, Clock, Info, X } from "lucide-react";
import { cn } from "cn";

/** Page title block. Actions sit to the right on wide screens and wrap below on narrow ones. */
export function PageHeader({ eyebrow, title, description, actions, className }: { eyebrow?: React.ReactNode; title: React.ReactNode; description?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="min-w-0 space-y-1.5">
        {eyebrow ? <p className="text-[11.5px] font-semibold tracking-[0.1em] text-primary uppercase">{eyebrow}</p> : null}
        <h1 className="text-[26px] leading-tight font-bold tracking-[-0.03em] text-balance md:text-[30px]">{title}</h1>
        {description ? <p className="max-w-[68ch] text-[15px] text-pretty text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/** A bordered card with an optional header band. Borders, not shadows. */
export function Panel({ title, eyebrow, action, children, className, bodyClassName, flush }: { title?: React.ReactNode; eyebrow?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string; flush?: boolean }) {
  return (
    <section className={cn("overflow-hidden rounded-[14px] border bg-card", className)}>
      {title || eyebrow || action ? (
        <header className="flex items-center gap-3 border-b px-5 py-3.5">
          <div className="min-w-0 flex-1">
            {eyebrow ? <p className="text-[11px] font-semibold tracking-[0.1em] text-faint uppercase">{eyebrow}</p> : null}
            {title ? <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em]">{title}</h2> : null}
          </div>
          {action}
        </header>
      ) : null}
      <div className={cn(flush ? "" : "p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function Metric({ label, value, unit, foot, tone, icon: Icon }: { label: string; value: React.ReactNode; unit?: string; foot?: React.ReactNode; tone?: Tone; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="rounded-[14px] border bg-card p-4 md:p-5">
      <div className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span>{label}</span>
        {Icon ? <Icon className="size-4 text-faint" /> : null}
      </div>
      <p className="mt-2 font-heading text-[26px] leading-none font-bold tracking-[-0.03em] tabular md:text-[28px]">
        {value}
        {unit ? <span className="ml-1.5 align-baseline text-sm font-semibold tracking-normal text-faint">{unit}</span> : null}
      </p>
      {foot ? <p className={cn("mt-2 text-[12.5px]", tone ? toneText[tone] : "text-muted-foreground")}>{foot}</p> : null}
    </div>
  );
}

export type Tone = "ok" | "warn" | "err" | "info" | "neutral";
const toneText: Record<Tone, string> = { ok: "text-ok", warn: "text-warn", err: "text-destructive", info: "text-info", neutral: "text-muted-foreground" };
const toneBg: Record<Tone, string> = { ok: "bg-ok-soft", warn: "bg-warn-soft", err: "bg-destructive/10", info: "bg-info-soft", neutral: "bg-muted" };
const toneIcon: Record<Tone, React.ComponentType<{ className?: string }>> = { ok: Check, warn: AlertTriangle, err: X, info: Info, neutral: Clock };

/** A status is always a glyph plus a word. */
export function Status({ tone, children, plain, className }: { tone: Tone; children: React.ReactNode; plain?: boolean; className?: string }) {
  const Icon = toneIcon[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full text-[12.5px] font-medium whitespace-nowrap", plain ? "" : `px-2 py-0.5 ${toneBg[tone]}`, toneText[tone], className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {children}
    </span>
  );
}

export function Pending({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-[12.5px] text-muted-foreground">
      <CircleDashed className="size-3.5" aria-hidden />
      {children}
    </span>
  );
}

/** Lot, plot, sale and receipt IDs: monospace so they can be read aloud and compared. */
export function Id({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[13px] tracking-tight", className)}>{children}</span>;
}

export function Kv({ k, v, mono, className }: { k: React.ReactNode; v: React.ReactNode; mono?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 border-b py-2.5 text-sm last:border-0", className)}>
      <span className="text-muted-foreground">{k}</span>
      <span className={cn("text-right font-medium tabular", mono && "font-mono text-[13px]")}>{v}</span>
    </div>
  );
}

export function SampleNote({ children }: { children: React.ReactNode }) {
  return <p className="text-xs text-faint">{children}</p>;
}

/** Wraps a table so it scrolls sideways on narrow screens instead of breaking the page. */
export function TableWrap({ children }: { children: React.ReactNode }) {
  return <div className="-mx-px overflow-x-auto">{children}</div>;
}
