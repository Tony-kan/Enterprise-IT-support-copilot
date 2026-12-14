import type { Metadata } from "next";

import { AreaGate } from "@/components/app-shell/area-gate";
import { ChatPage } from "@/features/chat/chat-page";
import { areaByHref } from "@/lib/navigation";

export const metadata: Metadata = { title: areaByHref("/chat").title };

export default function Page() {
  return (
    <AreaGate areaHref="/chat">
      <ChatPage />
    </AreaGate>
  );
}
