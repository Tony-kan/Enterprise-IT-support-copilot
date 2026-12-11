import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * A list pane and a detail pane. They sit side by side when their container
 * is at least 820px wide and stack otherwise, with a hairline between them
 * either way. Sized by the container, not the viewport, so the sidebar's
 * state does not matter.
 */
export function Panes({
  list,
  detail,
  listClassName,
  detailClassName,
}: {
  list: ReactNode;
  detail: ReactNode;
  /** Flex basis of the list pane when side by side, e.g. "@[820px]:flex-[1_1_300px]". */
  listClassName?: string;
  detailClassName?: string;
}) {
  return (
    <div className="@container">
      <div className="flex flex-col gap-6 @[820px]:flex-row @[820px]:gap-0">
        <div className={cn("flex min-w-0 flex-col gap-5 @[820px]:flex-[1_1_300px] @[820px]:pr-6", listClassName)}>
          {list}
        </div>
        <div
          className={cn(
            "flex min-w-0 flex-col border-t border-line pt-6 @[820px]:flex-[999_1_480px] @[820px]:border-t-0 @[820px]:border-l @[820px]:pt-0 @[820px]:pl-8",
            detailClassName,
          )}
        >
          {detail}
        </div>
      </div>
    </div>
  );
}
