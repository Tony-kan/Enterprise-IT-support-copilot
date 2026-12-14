import { cn } from "@/lib/utils";

/** The product mark: a terracotta rounded square with a white "→|" glyph. Decorative. */
export function ProductMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-terra text-white",
        className,
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-[60%]"
        fill="none"
        stroke="currentColor"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M5 12h9" />
        <path d="M10 7l5 5-5 5" />
        <path d="M19 5v14" />
      </svg>
    </span>
  );
}
