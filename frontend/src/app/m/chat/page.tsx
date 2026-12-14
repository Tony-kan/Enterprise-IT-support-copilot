import type { Metadata } from "next";

import { AreaGate } from "@/components/app-shell/area-gate";
import { MobileChat } from "@/features/chat/mobile-chat";

export const metadata: Metadata = { title: "Chat with Copilot (mobile)" };

/** Phone layout of the chat, outside the app shell. */
export default function Page() {
  return (
    <AreaGate areaHref="/chat">
      <MobileChat />
    </AreaGate>
  );
}
