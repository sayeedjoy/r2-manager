import { Suspense } from "react";
import { Outlet } from "react-router-dom";
import { PageLoading } from "@/components/page-loading";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { DemoBanner } from "@/components/demo";
import { AppSidebar } from "./app-sidebar";
import { AppHeader } from "./app-header";
import { CommandLauncher } from "@/features/command/command-launcher";

/** SidebarProvider writes this cookie on every toggle but never reads it, so the collapsed state would reset on reload. */
function sidebarWasOpen(): boolean {
  return !/(?:^|;\s*)sidebar_state=false(?:;|$)/.test(document.cookie);
}

/** NFR-05: a collapsible sidebar with the page in an inset panel beside it. Only the panel scrolls, so the sidebar and header stay put. */
export function AppShell() {
  return (
    <SidebarProvider defaultOpen={sidebarWasOpen()} className="h-svh">
      <AppSidebar />
      <SidebarInset className="min-w-0 overflow-hidden">
        <DemoBanner />
        <AppHeader />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Suspense fallback={<PageLoading />}>
            <Outlet />
          </Suspense>
        </div>
      </SidebarInset>
      <CommandLauncher />
    </SidebarProvider>
  );
}
