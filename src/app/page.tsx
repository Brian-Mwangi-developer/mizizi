import { ArrowRight, Check, FileText, Lock, Map as MapIcon, ScanLine, Table2 } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { ChainSteps, FloatIn, Reveal } from "@/components/landing/reveal";
import { buttonVariants } from "@/components/ui/button";
import { BRAND } from "@/lib/brand";
import { cn } from "cn";
import hillside from "../../public/images/landing/hillside-harvest.jpg";
import handPicking from "../../public/images/landing/hand-picking.jpg";
import cherries from "../../public/images/landing/cherries-in-hands.jpg";
import greenBeans from "../../public/images/landing/green-beans.jpg";
import basket from "../../public/images/landing/cherries-basket.jpg";

export const metadata: Metadata = {
  title: `${BRAND.name} · Kenyan coffee, traced to the plot`,
  description: "Cooperatives record every delivery against the plot it came from. Licensed exporters receive the evidence an EU importer needs for the EUDR due diligence statement.",
};

const chain = [
  { figure: "1", unit: "plot", title: "Where it grew", body: "Every plot is mapped as a point, or a polygon above four hectares, and checked against forest cover at the end of 2020." },
  { figure: "38.5", unit: "kg", title: "Weighed at the factory", body: "The clerk records the member, the plot and the weight. The farmer gets an SMS receipt before leaving." },
  { figure: "212", unit: "farmers", title: "Pooled into parchment", body: "Hundreds of deliveries become one lot. Each kilogram keeps its link to the plot it came from." },
  { figure: "4", unit: "grades", title: "Split at the dry mill", body: "The outturn turns one lot into AA, AB, PB and C. Mass balance is checked at every step." },
  { figure: "1", unit: "pack", title: "Sold and shipped", body: "The exporter traces exactly what it bought and sends the EU importer a signed evidence pack." },
];

export default function Landing() {
  return (
    <div className="bg-background text-foreground">
      <header className="absolute inset-x-0 top-0 z-30">
        <nav className="mx-auto flex h-20 max-w-[1240px] items-center gap-8 px-5 md:px-8" aria-label="Main">
          <Link href="/" className="flex items-center gap-2.5 text-white">
            <Logo inverted className="size-8" />
            <span className="font-heading text-xl font-bold tracking-[-0.02em]">{BRAND.name}</span>
          </Link>
          <div className="hidden items-center gap-7 text-[14.5px] text-white/80 lg:flex">
            <a href="#how" className="hover:text-white">How it works</a>
            <a href="#cooperatives" className="hover:text-white">Cooperatives</a>
            <a href="#exporters" className="hover:text-white">Exporters</a>
            <Link href="/verify" className="hover:text-white">Verify a document</Link>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/sign-in" className="inline-flex h-10 items-center rounded-full px-3 text-[14.5px] font-medium text-white hover:bg-white/10 sm:px-4">
              Sign in
            </Link>
            <Link href="/apply" className="inline-flex h-10 items-center rounded-full bg-white px-5 text-[14.5px] font-semibold text-[#0F2E2B] hover:bg-white/90">
              Apply for access
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative isolate min-h-[100svh] overflow-hidden bg-deep">
        <Image src={hillside} alt="A farmer picking coffee cherries on a hillside plantation" priority placeholder="blur" fill sizes="100vw" className="-z-10 object-cover opacity-55" />
        <div className="absolute inset-0 -z-10 bg-[#0F2E2B]/55" aria-hidden />
        <div className="mx-auto grid min-h-[100svh] max-w-[1240px] items-end gap-12 px-5 pt-32 pb-16 md:px-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:pb-24">
          <div className="max-w-[760px] text-white">
            <Reveal>
              <p className="text-[15px] text-white/75">Coffee traceability for Kenyan cooperatives and licensed exporters</p>
            </Reveal>
            <Reveal delay={0.08}>
              <h1 className="mt-5 font-heading text-[44px] leading-[1.02] font-bold tracking-[-0.045em] text-balance sm:text-[60px] lg:text-[76px]">Every lot of coffee, traced to the plot it grew on.</h1>
            </Reveal>
            <Reveal delay={0.16}>
              <p className="mt-6 max-w-[560px] text-lg leading-relaxed text-pretty text-white/80">
                Cooperatives record each delivery against its plot. Exporters receive the exact evidence an EU importer needs for the deforestation regulation. Farmers see every shilling.
              </p>
            </Reveal>
            <Reveal delay={0.24} className="mt-9 flex flex-wrap gap-3">
              <Link href="/apply" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-[#0F2E2B] hover:bg-white/90">
                Apply for access <ArrowRight className="size-4" />
              </Link>
              <a href="#how" className="inline-flex h-12 items-center rounded-full border border-white/30 px-6 text-[15px] font-medium text-white hover:bg-white/10">
                See how it works
              </a>
            </Reveal>
          </div>
          <FloatIn className="hidden lg:block">
            <div className="rounded-[22px] border border-white/15 bg-[#0B2522]/80 p-6 text-white backdrop-blur-md">
              <p className="text-[13px] text-white/60">Shipment to Rotterdam</p>
              <p className="mt-1 font-heading text-[26px] font-bold tracking-[-0.03em]">1,954 kg traced</p>
              <dl className="mt-6 space-y-3.5 text-[14.5px]">
                {[
                  ["Plots", "84 mapped"],
                  ["Farmers", "70 with consent"],
                  ["Forest check", "Clear after 2020"],
                  ["Mass balance", "Reconciled"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between border-b border-white/10 pb-3.5 last:border-0 last:pb-0">
                    <dt className="text-white/60">{k}</dt>
                    <dd className="flex items-center gap-2 font-medium">
                      <Check className="size-4 text-[#8FCFC4]" /> {v}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-6 flex items-center gap-2 rounded-xl bg-white/[0.06] px-3.5 py-3 text-[13px] text-white/75">
                <ScanLine className="size-4 text-[#8FCFC4]" /> Signed evidence pack, verifiable by QR
              </p>
            </div>
          </FloatIn>
        </div>
      </section>

      {/* Facts */}
      <section className="border-b">
        <div className="mx-auto grid max-w-[1240px] grid-cols-2 gap-y-10 px-5 py-14 md:grid-cols-4 md:px-8">
          {[
            ["30 Dec 2026", "when the EU deforestation rules start applying to large and medium operators"],
            ["Every plot", "needs a location for the importer's statement, even from a low risk country"],
            ["About 80%", "of Kenyan coffee is sold through the Nairobi Coffee Exchange"],
            ["Nothing", "is ever charged to farmers. Cooperatives and exporters pay"],
          ].map(([a, b], i) => (
            <Reveal key={a} delay={i * 0.06} className="pr-6">
              <p className="font-heading text-[28px] font-bold tracking-[-0.035em] md:text-[32px]">{a}</p>
              <p className="mt-2 max-w-[240px] text-[14.5px] leading-relaxed text-muted-foreground">{b}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-[1240px] scroll-mt-10 px-5 py-24 md:px-8 md:py-32">
        <Reveal className="max-w-[720px]">
          <p className="text-[15px] font-medium text-primary">How it works</p>
          <h2 className="mt-3 font-heading text-[36px] leading-[1.05] font-bold tracking-[-0.04em] text-balance md:text-[52px]">Lineage survives every pool and every split.</h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">Coffee loses its origin twice: when deliveries are pooled at the factory, and when the dry mill splits a lot into grades. Mizizi Trace records both as weighed events, so any kilogram sold can still name its plots.</p>
        </Reveal>
        <div className="mt-14">
          <ChainSteps steps={chain} />
        </div>
      </section>

      {/* Cooperatives */}
      <section id="cooperatives" className="scroll-mt-10 bg-card">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-2 lg:gap-20">
          <Reveal className="relative aspect-[4/5] overflow-hidden rounded-[24px] lg:order-2">
            <Image src={cherries} alt="Hands holding freshly picked red and yellow coffee cherries" placeholder="blur" fill sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" />
          </Reveal>
          <div>
            <Reveal>
              <p className="text-[15px] font-medium text-primary">For cooperatives</p>
              <h2 className="mt-3 font-heading text-[34px] leading-[1.06] font-bold tracking-[-0.04em] text-balance md:text-[46px]">Run the factory. The evidence builds itself.</h2>
              <p className="mt-5 text-lg leading-relaxed text-muted-foreground">Record deliveries at the scale, even when the network drops. Pool lots, enter the miller&apos;s outturn and pay members, all from the records you already keep.</p>
            </Reveal>
            <Reveal delay={0.1}>
              <ul className="mt-9 space-y-5">
                {[
                  ["Deliveries in seconds", "Member, plot, weight. Saved offline and synced later, with an SMS receipt in Kiswahili."],
                  ["Mass balance you can trust", "Cherry to parchment to clean coffee, checked against each factory's own ratios."],
                  ["Payouts members can follow", "Pro rata by kilograms, every deduction shown, and the premium share passed on."],
                  ["Consent on record", "You hold each farmer's consent and can tell them exactly who opened their plot data."],
                ].map(([t, d]) => (
                  <li key={t} className="flex gap-4">
                    <Check className="mt-1 size-5 shrink-0 text-primary" />
                    <span>
                      <span className="block text-[16px] font-semibold">{t}</span>
                      <span className="block text-[15px] leading-relaxed text-muted-foreground">{d}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Exporters */}
      <section id="exporters" className="scroll-mt-10">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-24 md:px-8 md:py-32 lg:grid-cols-2 lg:gap-20">
          <Reveal className="relative aspect-[4/5] overflow-hidden rounded-[24px]">
            <Image src={greenBeans} alt="Green coffee beans drying beside parchment husks" placeholder="blur" fill sizes="(min-width: 1024px) 600px, 100vw" className="object-cover" />
          </Reveal>
          <div>
            <Reveal>
              <p className="text-[15px] font-medium text-primary">For licensed exporters</p>
              <h2 className="mt-3 font-heading text-[34px] leading-[1.06] font-bold tracking-[-0.04em] text-balance md:text-[46px]">Hand your EU buyer the proof, not a promise.</h2>
              <p className="mt-5 text-lg leading-relaxed text-muted-foreground">Search any lot you bought, at auction or direct, and see every plot behind your share of it. When a shipment is ready, sign one pack and send a link.</p>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="mt-9 overflow-hidden rounded-[18px] border bg-card">
                {[
                  [FileText, "Evidence report", "Five pages the compliance team can read"],
                  [MapIcon, "Plot geolocation", "GeoJSON ready for the due diligence statement"],
                  [Table2, "Supply chain and mass balance", "Every actor, every pool and split, in kilograms"],
                  [Lock, "Manifest and certificate", "File fingerprints, a signature and a QR code anyone can scan"],
                ].map(([I, t, d]) => {
                  const Icon = I as React.ComponentType<{ className?: string }>;
                  return (
                    <div key={t as string} className="flex items-center gap-4 border-b px-5 py-4 last:border-0">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-soft text-primary">
                        <Icon className="size-5" />
                      </span>
                      <span>
                        <span className="block text-[15px] font-semibold">{t as string}</span>
                        <span className="block text-[14px] text-muted-foreground">{d as string}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Trust */}
      <section className="bg-deep text-white">
        <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 py-24 md:px-8 md:py-28 lg:grid-cols-[minmax(0,1fr)_480px]">
          <Reveal>
            <p className="text-[15px] font-medium text-[#8FCFC4]">Built to be checked</p>
            <h2 className="mt-3 font-heading text-[34px] leading-[1.06] font-bold tracking-[-0.04em] text-balance md:text-[46px]">Scan the code. See if the document is still true.</h2>
            <p className="mt-5 max-w-[560px] text-lg leading-relaxed text-white/75">Every report and certificate carries a QR code that opens the live record. A copy that was changed, or replaced by a newer version, says so the moment it is scanned.</p>
            <Link href="/verify" className="mt-8 inline-flex h-12 items-center gap-2 rounded-full border border-white/30 px-6 text-[15px] font-medium hover:bg-white/10">
              Verify a document <ArrowRight className="size-4" />
            </Link>
          </Reveal>
          <Reveal delay={0.1}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-1">
              {[
                ["Authentic and current", "Issued through Mizizi Trace, unchanged, latest version", "bg-[#1E6B4F]"],
                ["Superseded", "An older version. Ask the exporter for the new one", "bg-[#93590B]"],
                ["Not verified", "The file or code does not match what was issued", "bg-[#B3372B]"],
              ].map(([t, d, c]) => (
                <div key={t} className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                  <span className={cn("size-3 shrink-0 rounded-full", c)} aria-hidden />
                  <span>
                    <span className="block font-semibold">{t}</span>
                    <span className="block text-[14px] text-white/65">{d}</span>
                  </span>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Farmers */}
      <section className="mx-auto max-w-[1240px] px-5 py-24 md:px-8 md:py-32">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-[480px_minmax(0,1fr)] lg:gap-20">
          <Reveal className="relative aspect-square overflow-hidden rounded-[24px]">
            <Image src={handPicking} alt="A hand picking ripe red coffee cherries from the branch" placeholder="blur" fill sizes="(min-width: 1024px) 480px, 100vw" className="object-cover" />
          </Reveal>
          <div className="flex flex-col justify-center">
            <Reveal>
              <p className="text-[15px] font-medium text-primary">Farmers first</p>
              <h2 className="mt-3 font-heading text-[34px] leading-[1.06] font-bold tracking-[-0.04em] text-balance md:text-[46px]">The people who grow the coffee never pay for the proof.</h2>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
                {[
                  ["No app, no fees", "Farmers need no smartphone and no account. Their cooperative records them."],
                  ["Every shilling explained", "Kilograms, sale price, deductions and payout arrive by SMS."],
                  ["A share of the premium", "A set share of any traceability premium goes back, pro rata by kilograms."],
                  ["Faster payment", "Days from sale to payout are tracked on every run, with a 14 day target."],
                ].map(([t, d]) => (
                  <div key={t}>
                    <p className="text-[16px] font-semibold">{t}</p>
                    <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">{d}</p>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Closing */}
      <section className="relative isolate overflow-hidden">
        <Image src={basket} alt="" placeholder="blur" fill sizes="100vw" className="-z-10 object-cover" />
        <div className="absolute inset-0 -z-10 bg-[#0F2E2B]/80" aria-hidden />
        <div className="mx-auto max-w-[1240px] px-5 py-28 text-center text-white md:px-8 md:py-36">
          <Reveal>
            <h2 className="mx-auto max-w-[820px] font-heading text-[36px] leading-[1.05] font-bold tracking-[-0.04em] text-balance md:text-[56px]">Ready before your buyer asks.</h2>
            <p className="mx-auto mt-5 max-w-[560px] text-lg text-white/80">Apply with your Coffee Act licence. We review every organisation before any farmer data is visible.</p>
            <div className="mt-9 flex flex-wrap justify-center gap-3">
              <Link href="/apply" className="inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-[#0F2E2B] hover:bg-white/90">
                Apply for access <ArrowRight className="size-4" />
              </Link>
              <Link href="/sign-in" className={buttonVariants({ variant: "ghost", className: "h-12 rounded-full border border-white/30 px-6 text-[15px] text-white hover:bg-white/10 hover:text-white" })}>
                Sign in
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-6 px-5 py-10 text-sm text-muted-foreground md:flex-row md:items-center md:px-8">
          <div className="flex items-center gap-2 text-foreground">
            <Logo className="size-6" />
            <span className="font-heading font-bold">{BRAND.name}</span>
            <span className="text-muted-foreground">· {BRAND.meaning}</span>
          </div>
          <p className="md:ml-auto">Built for Kenyan coffee under the Coffee Act 2026 and the EU deforestation regulation. Dates and rules should be checked against official sources.</p>
          <p>Photos from Pexels</p>
        </div>
      </footer>
    </div>
  );
}
