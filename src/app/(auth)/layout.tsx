import { ArrowRight, Boxes, Layers, Leaf, Scale, Ship } from "lucide-react";
import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { BRAND } from "@/lib/brand";

const chain = [
  { icon: Leaf, a: "Plot GK-04127-A", b: "0.8 ha · clear after 2020" },
  { icon: Scale, a: "Delivery 44.0 kg", b: "Kagumoini Factory" },
  { icon: Boxes, a: "Parchment P-26-117", b: "70 farmers pooled" },
  { icon: Layers, a: "Graded AA-26-117", b: "Central Dry Mill outturn" },
  { icon: Ship, a: "Shipment SHP-0391", b: "Mombasa to Rotterdam" },
];

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[minmax(0,560px)_1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-deep p-12 text-on-deep lg:flex">
        <Link href="/" className="flex items-center gap-2.5 text-white">
          <Logo inverted className="size-8" />
          <span className="font-heading text-xl font-bold tracking-[-0.02em]">{BRAND.name}</span>
        </Link>
        <div className="space-y-8">
          <div className="space-y-4">
            <h2 className="font-heading text-[40px] leading-[1.08] font-bold tracking-[-0.035em] text-white">Every lot traced back to the plot it grew on.</h2>
            <p className="max-w-md text-[15.5px] leading-relaxed">For cooperatives that record and pay, and licensed exporters who need EU-ready evidence for every lot they buy.</p>
          </div>
          <ol className="space-y-2.5">
            {chain.map((c, i) => (
              <li key={c.a} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3">
                <c.icon className="size-4 shrink-0 text-[#8FCFC4]" aria-hidden />
                <span className="flex-1 text-sm font-medium text-white">{c.a}</span>
                <span className="text-xs">{c.b}</span>
                {i < chain.length - 1 ? <ArrowRight className="sr-only" /> : null}
              </li>
            ))}
          </ol>
        </div>
        <p className="text-xs">EUDR evidence · Coffee Act 2026 · Consent logged for every farmer</p>
      </aside>
      <main className="flex flex-col">
        <div className="flex items-center justify-between p-5 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <Logo className="size-7" />
            <span className="font-heading text-lg font-bold">{BRAND.name}</span>
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[440px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
