import type { Metadata } from "next";

import { MobileChat } from "@/features/chat/mobile-chat";

export const metadata: Metadata = { title: "Chat with Relay (mobile)" };

/** Phone layout of the chat, outside the app shell. */
export default function Page() {
  return <MobileChat />;
}
