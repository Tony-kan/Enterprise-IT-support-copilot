import type { CSSProperties } from "react";

import { AppSidebar } from "@/components/app-shell/app-sidebar";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

/** Shell for every signed-in screen: sidebar navigation and a header bar. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SidebarProvider style={{ "--sidebar-width": "15rem" } as CSSProperties}>
      <AppSidebar />
      {/* The header stays put and the content scrolls under it, so a page such as
          chat can fill the window and scroll its parts on their own. */}
      <SidebarInset className="h-svh min-w-0">
        <header className="flex min-h-14 shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2">
          <SidebarTrigger className="-ml-1 size-11" aria-label="Show or hide the navigation" />
          <Separator orientation="vertical" className="max-sm:hidden data-vertical:h-4 data-vertical:self-auto" />
          {/* PROJECT_OVERVIEW.md §20.11: keep what works apart from what is shown. */}
          <p className="text-sm text-muted-foreground">
            <span className="font-semibold text-ink-3">Prototype.</span> Sign-in, chat, tickets, the
            knowledge library and search are real. The incident workspace and analytics use sample
            data for the fictional CRDG and save nothing.
          </p>
        </header>
        {/* Always renders the page; each page applies its own role gate (AreaGate). */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto px-[clamp(16px,4vw,56px)] py-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
