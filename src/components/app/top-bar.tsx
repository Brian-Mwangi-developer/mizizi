import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";

export function TopBar({ orgName, county }: { orgName: string; county: string | null }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/75 md:px-6">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="h-5" />
      <p className="min-w-0 truncate text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{orgName}</span>
        {county ? <span className="hidden sm:inline"> · {county} County</span> : null}
      </p>
    </header>
  );
}
