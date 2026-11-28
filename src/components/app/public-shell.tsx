import Link from "next/link";
import { Logo } from "@/components/app/logo";
import { BRAND } from "@/lib/brand";

export function PublicShell({ children, right, label = "Verification" }: { children: React.ReactNode; right?: React.ReactNode; label?: string }) {
  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex h-16 max-w-[1100px] items-center gap-3 px-5">
          <Link href="/" className="flex items-center gap-2">
            <Logo className="size-7" />
            <span className="font-heading text-lg font-bold tracking-[-0.02em]">{BRAND.name}</span>
          </Link>
          <span className="hidden text-sm text-muted-foreground sm:inline">· {label}</span>
          <div className="ml-auto">{right}</div>
        </div>
      </header>
      <main className="mx-auto max-w-[1100px] px-5 py-10">{children}</main>
    </div>
  );
}
