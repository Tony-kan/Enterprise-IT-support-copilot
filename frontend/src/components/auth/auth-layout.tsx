import { ListChecks, MessageSquare, UserRoundCheck } from "lucide-react";
import type { ReactNode } from "react";

import { ProductMark } from "@/components/common/product-mark";
import { PRODUCT } from "@/lib/product";
import { ORGANIZATION } from "@/mocks/organization";

import { ProductArt } from "./product-art";

const FEATURES = [
  { icon: MessageSquare, label: "Describe it your way" },
  { icon: ListChecks, label: "Step-by-step fixes" },
  { icon: UserRoundCheck, label: "Handed to IT when needed" },
];

function Brand({ className }: { className?: string }) {
  return (
    <div className={className}>
      <div className="flex items-center gap-2.5">
        <ProductMark />
        <div>
          <p className="text-xl leading-tight font-bold text-ink">{PRODUCT.name}</p>
          <p className="text-[13px] leading-snug text-muted-foreground">{ORGANIZATION.name}</p>
        </div>
      </div>
    </div>
  );
}

/** A faded grid and a soft terracotta glow behind the brand panel. */
function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,var(--line)_1px,transparent_1px),linear-gradient(to_bottom,var(--line)_1px,transparent_1px)] bg-size-[48px_48px] mask-[radial-gradient(ellipse_at_top_right,black_10%,transparent_70%)]" />
      <div className="absolute -bottom-40 -left-40 size-112 rounded-full bg-terra-soft blur-3xl" />
    </div>
  );
}

/**
 * The app's pages for signed-out people (sign-in failed, signed out): a brand
 * panel on wide screens and the action on the right. The local identity
 * provider's own sign-in page repeats this layout and wording in its theme
 * (infrastructure/keycloak/themes/itsc); keep the two in step. Sign-in itself happens at the organization's identity
 * provider (docs/adr/0011); these pages only lead there and back.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh flex-1 lg:grid-cols-2">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-sidebar p-10 lg:flex">
        <Backdrop />
        <Brand className="relative" />
        <div className="relative flex max-w-xl flex-col gap-4">
          <ProductArt className="mb-4" />
          <p className="max-w-md text-[30px] leading-tight font-bold tracking-[-0.02em] text-ink">
            Describe the problem. Get it fixed, or get it to IT.
          </p>
          <p className="max-w-md text-[15px] leading-relaxed text-ink-3">
            Copilot answers from your organization’s approved IT documentation and shows where each
            step comes from. When a fix needs a technician, it hands over what you have already
            tried, so you are not asked again.
          </p>
          <ul aria-label="What Copilot does" className="flex max-w-md flex-wrap gap-2">
            {FEATURES.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="flex items-center gap-1.5 rounded-full border border-line-strong bg-surface/70 px-3 py-1 text-[13px] text-ink-3"
              >
                <Icon aria-hidden size={14} strokeWidth={1.75} className="text-terra-text" />
                {label}
              </li>
            ))}
          </ul>
        </div>
        {/* PROJECT_OVERVIEW.md §20.11: say what is real. */}
        <p className="relative text-[13px] text-muted-foreground">
          Prototype: sign-in, tickets and the knowledge library are real; the rest uses sample data.
        </p>
      </aside>

      <main className="flex flex-col items-center justify-center px-4 py-12">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <Brand className="lg:hidden" />
          {children}
          <p className="text-[13px] text-muted-foreground lg:hidden">
            Prototype: sign-in, tickets and the knowledge library are real; the rest uses sample data.
          </p>
        </div>
      </main>
    </div>
  );
}
