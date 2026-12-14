import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

import { ProductMark } from "./product-mark";

/** One message. The person's sits in a bubble on the right; Copilot's sits beside its mark, unboxed. */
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
        <p className="max-w-[80%] rounded-[18px_18px_4px_18px] bg-bubble-user px-4 py-3 text-base text-ink">
          <span className="sr-only">You said: </span>
          {children}
        </p>
      </div>
    );
  }
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <ProductMark className="size-[30px] rounded-[9px]" />
      <div className="min-w-0 flex-1 pt-0.5 text-base text-ink">
        <span className="sr-only">Copilot said: </span>
        {children}
      </div>
    </div>
  );
}
