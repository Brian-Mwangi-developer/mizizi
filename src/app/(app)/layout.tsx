import { Suspense } from "react";
import { AppSidebar } from "@/components/app/app-sidebar";
import { TopBar } from "@/components/app/top-bar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { Skeleton } from "@/components/ui/skeleton";
import { ROLE_LABEL } from "@/lib/roles";
import { requireOrg } from "@/lib/session";

// Signed-in pages read the session on every request; let them block on the server.
export const instant = false;

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const ctx = await requireOrg();
  return (
    <SidebarProvider>
      <AppSidebar org={{ name: ctx.org.name, kind: ctx.org.kind }} user={{ name: ctx.user.name, email: ctx.user.email }} roleLabel={ROLE_LABEL[ctx.role] ?? ctx.role} />
      <SidebarInset className="min-w-0 bg-background">
        <TopBar orgName={ctx.org.name} county={ctx.org.county} />
        <main className="mx-auto w-full max-w-[1320px] px-4 pt-6 pb-16 md:px-8 md:pt-8">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-svh">
      <div className="hidden w-64 bg-deep md:block" />
      <div className="flex-1 space-y-4 p-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    </div>
  );
}
