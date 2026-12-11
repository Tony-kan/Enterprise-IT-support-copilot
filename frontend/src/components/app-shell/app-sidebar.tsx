import { LifeBuoy } from "lucide-react";
import { Suspense } from "react";

import { Sidebar, SidebarContent, SidebarHeader } from "@/components/ui/sidebar";

import { ActiveSidebarNav, SidebarNavMenu } from "./sidebar-nav";

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <LifeBuoy className="size-5 shrink-0" aria-hidden />
          <span className="truncate font-semibold group-data-[collapsible=icon]:hidden">
            IT Support Copilot
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        {/* With cacheComponents, usePathname can suspend on dynamic routes. The
            fallback is the same menu without a highlighted item. */}
        <Suspense fallback={<SidebarNavMenu pathname={null} />}>
          <ActiveSidebarNav />
        </Suspense>
      </SidebarContent>
    </Sidebar>
  );
}
