import { cn } from "@/lib/utils";

/** Guided steps: done, done, current, still to come. */
const STEPS = [
  { y: 108, width: 132, state: "done" },
  { y: 138, width: 108, state: "done" },
  { y: 168, width: 146, state: "current" },
  { y: 198, width: 96, state: "todo" },
] as const;

/**
 * Copilot's idea in one picture: someone describes a problem in their own words,
 * Copilot walks them through approved steps one at a time, and it ends either
 * fixed or handed over to IT with the work so far.
 *
 * Decoration only. Bars stand in for text, so no message, procedure or ticket
 * is invented (PROJECT_OVERVIEW.md §20.12). Colours are design tokens.
 */
export function ProductArt({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 440 250"
      className={cn("h-auto w-full max-w-[440px]", className)}
      fill="none"
    >
      {/* The person's message */}
      <rect x="196" y="8" width="196" height="46" rx="16" className="fill-bubble-user" />
      <rect x="214" y="22" width="132" height="7" rx="3.5" className="fill-ink-3 opacity-30" />
      <rect x="214" y="35" width="88" height="7" rx="3.5" className="fill-ink-3 opacity-30" />

      {/* The product mark */}
      <rect x="8" y="78" width="36" height="36" rx="10" className="fill-terra" />
      <g transform="translate(14 84)" className="stroke-white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12h9" />
        <path d="M10 7l5 5-5 5" />
        <path d="M19 5v14" />
      </g>

      {/* Guided steps */}
      <rect x="58" y="78" width="236" height="150" rx="16" className="fill-surface stroke-line" strokeWidth="1.5" />
      <rect x="78" y="92" width="44" height="4" rx="2" className="fill-terra" />
      <rect x="126" y="92" width="44" height="4" rx="2" className="fill-terra opacity-70" />
      <rect x="174" y="92" width="44" height="4" rx="2" className="fill-line" />
      {STEPS.map((step) => (
        <g key={step.y}>
          {step.state === "done" ? (
            <>
              <circle cx="88" cy={step.y + 12} r="8" className="fill-ok" />
              <path
                d={`M84.5 ${step.y + 12}l2.5 2.5 4.5-5`}
                className="stroke-white"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </>
          ) : step.state === "current" ? (
            <circle cx="88" cy={step.y + 12} r="7" className="fill-terra-soft stroke-terra" strokeWidth="2" />
          ) : (
            <circle cx="88" cy={step.y + 12} r="7" className="stroke-line-strong" strokeWidth="2" />
          )}
          <rect
            x="106"
            y={step.y + 8}
            width={step.width}
            height="8"
            rx="4"
            className={step.state === "current" ? "fill-ink-3 opacity-45" : "fill-ink-3 opacity-20"}
          />
        </g>
      ))}

      {/* Two ways it ends */}
      <path d="M294 130 C 320 130 318 102 344 102" className="stroke-line-strong" strokeWidth="1.5" strokeDasharray="4 4" />
      <path d="M294 176 C 320 176 318 196 344 196" className="stroke-line-strong" strokeWidth="1.5" strokeDasharray="4 4" />

      {/* Fixed */}
      <rect x="344" y="82" width="88" height="40" rx="12" className="fill-ok-soft" />
      <circle cx="364" cy="102" r="8" className="fill-ok" />
      <path d="M360.5 102l2.5 2.5 4.5-5" className="stroke-white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="378" y="98" width="40" height="8" rx="4" className="fill-ok-ink opacity-40" />

      {/* Handed over to IT, with the work so far */}
      <rect x="344" y="176" width="88" height="40" rx="12" className="fill-terra-soft" />
      <rect x="356" y="188" width="16" height="16" rx="4" className="stroke-terra" strokeWidth="1.8" />
      <path d="M360 194h8M360 198h5" className="stroke-terra" strokeWidth="1.6" strokeLinecap="round" />
      <rect x="378" y="192" width="40" height="8" rx="4" className="fill-terra-ink opacity-40" />
    </svg>
  );
}
