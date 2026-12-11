import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { ProductMark } from "./product-mark";

/** One message. The person's on the right; Relay's on the left with its mark. */
export function ChatBubble({
  from,
  children,
  className,
}: {
  from: "user" | "assistant";
  children: ReactNode;
  className?: string;
}) {
  if (from === "user") {
    return (
      <div className={cn("flex justify-end", className)}>
        <p className="max-w-[85%] rounded-[16px_16px_4px_16px] bg-bubble-user px-4 py-3 text-base text-ink">
          <span className="sr-only">You said: </span>
          {children}
        </p>
      </div>
    );
  }
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <ProductMark className="size-8 rounded-[9px]" />
      <div className="min-w-0 max-w-[85%] rounded-[4px_16px_16px_16px] border border-line bg-surface px-4 py-3 text-base text-ink">
        <span className="sr-only">Relay said: </span>
        {children}
      </div>
    </div>
  );
}
