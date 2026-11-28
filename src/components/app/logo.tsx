import { cn } from "cn";

/** Mizizi mark: a stem with three roots, drawn on a rounded tile. */
export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="9" className={inverted ? "fill-white" : "fill-primary"} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.4" className={inverted ? "stroke-[#0F2E2B]" : "stroke-white"}>
        <path d="M16 6.5v10" />
        <path d="M16 16.5c0 4-4.5 4.5-6.5 9" />
        <path d="M16 16.5v9" />
        <path d="M16 16.5c0 4 4.5 4.5 6.5 9" />
        <path d="M16 10c-2.4-.2-4-1.6-4.6-3.6 2.4-.2 4 .9 4.6 3.6Z" />
      </g>
    </svg>
  );
}
