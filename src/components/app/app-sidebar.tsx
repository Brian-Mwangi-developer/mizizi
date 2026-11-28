"use client";

import { BookCheck, Boxes, ClipboardList, FileCheck2, Gauge, Landmark, LogOut, Map, MessageSquareText, Moon, Network, Scale, Search, Ship, ShieldCheck, Sun, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from "@/components/ui/sidebar";
import { authClient } from "@/lib/auth-client";
import { BRAND } from "@/lib/brand";
import { initials } from "@/lib/format";
import { Logo } from "./logo";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; exact?: boolean };

const NAV: Record<"cooperative" | "exporter", { label: string; items: Item[] }[]> = {
  cooperative: [
    { label: "Workspace", items: [
      { href: "/coop", label: "Overview", icon: Gauge, exact: true },
      { href: "/coop/deliveries", label: "Deliveries", icon: Scale },
      { href: "/coop/members", label: "Members", icon: Users },
      { href: "/coop/lots", label: "Lots & outturns", icon: Boxes },
      { href: "/coop/sales", label: "Sales", icon: Landmark },
      { href: "/coop/payouts", label: "Payouts", icon: Wallet },
    ] },
    { label: "Evidence", items: [
      { href: "/coop/plots", label: "Plots & mapping", icon: Map },
      { href: "/coop/evidence", label: "Consent & access", icon: ShieldCheck },
      { href: "/coop/sms", label: "SMS outbox", icon: MessageSquareText },
    ] },
  ],
  exporter: [
    { label: "Workspace", items: [
      { href: "/exporter", label: "Overview", icon: Gauge, exact: true },
      { href: "/exporter/lots", label: "Purchased lots", icon: ClipboardList },
      { href: "/exporter/trace", label: "Trace a lot", icon: Network },
    ] },
    { label: "EUDR", items: [
      { href: "/exporter/packs", label: "Reports & DDS packs", icon: FileCheck2 },
      { href: "/exporter/packs/new", label: "New pack", icon: Ship, exact: true },
      { href: "/verify", label: "Verify a document", icon: BookCheck },
    ] },
  ],
};

export function AppSidebar({ org, user, roleLabel }: { org: { name: string; kind: "cooperative" | "exporter" }; user: { name: string; email: string }; roleLabel: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpenMobile } = useSidebar();
  const { resolvedTheme, setTheme } = useTheme();
  const active = (it: Item) => (it.exact ? pathname === it.href : pathname === it.href || pathname.startsWith(it.href + "/")) && !(it.href === "/exporter/packs" && pathname === "/exporter/packs/new");

  async function signOut() {
    await authClient.signOut();
    toast.success("Signed out");
    router.push("/sign-in");
    router.refresh();
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="gap-3 px-3 pt-4">
        <Link href={org.kind === "cooperative" ? "/coop" : "/exporter"} className="flex items-center gap-2 px-1 text-sidebar-primary" aria-label={`${BRAND.name} home`}>
          <Logo className="size-7 shrink-0" inverted />
          <span className="font-heading text-[17px] font-bold tracking-[-0.02em] group-data-[collapsible=icon]:hidden">{BRAND.name}</span>
        </Link>
        <div className="rounded-xl bg-sidebar-accent px-3 py-2.5 group-data-[collapsible=icon]:hidden">
          <p className="truncate text-[13px] font-semibold text-sidebar-primary">{org.name}</p>
          <p className="text-[11.5px]">{org.kind === "cooperative" ? "Cooperative" : "Licensed exporter"}</p>
        </div>
      </SidebarHeader>
      <SidebarContent className="px-1">
        {NAV[org.kind].map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel className="text-[10.5px] tracking-[0.12em] text-sidebar-foreground/60 uppercase">{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((it) => (
                  <SidebarMenuItem key={it.href}>
                    <SidebarMenuButton
                      isActive={active(it)}
                      tooltip={it.label}
                      className="h-9 text-[14px] data-active:bg-sidebar-accent data-active:font-semibold data-active:text-sidebar-primary"
                      render={<Link href={it.href} onClick={() => setOpenMobile(false)} />}
                    >
                      <it.icon />
                      <span>{it.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter className="px-3 pb-4">
        <DropdownMenu>
          <DropdownMenuTrigger render={<button className="flex w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring" />}>
            <Avatar className="size-8">
              <AvatarFallback className="bg-sidebar-accent text-xs font-semibold text-sidebar-primary">{initials(user.name)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
              <span className="block truncate text-[13px] font-semibold text-sidebar-primary">{user.name}</span>
              <span className="block truncate text-[11.5px]">{roleLabel}</span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-normal">
                <span className="block text-sm font-semibold text-foreground">{user.name}</span>
                <span className="block text-xs text-muted-foreground">{user.email}</span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
              {resolvedTheme === "dark" ? <Sun /> : <Moon />}
              {resolvedTheme === "dark" ? "Light theme" : "Dark theme"}
            </DropdownMenuItem>
            {org.kind === "exporter" ? (
              <DropdownMenuItem render={<Link href="/exporter/trace" />}>
                <Search />
                Trace a lot
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={signOut}>
              <LogOut />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
