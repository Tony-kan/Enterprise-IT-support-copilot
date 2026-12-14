import type { ReactNode } from "react";

import { ProductMark } from "@/components/common/product-mark";
import { buttonVariants } from "@/components/ui/button";
import { ORGANIZATION } from "@/mocks/organization";

/** Centred panel for the pages a signed-out person sees. */
export function AuthPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="flex w-full max-w-md flex-col gap-6 rounded-2xl border border-line bg-surface p-8">
        <div className="flex items-center gap-2.5">
          <ProductMark />
          <div>
            <p className="text-xl leading-tight font-bold text-ink">Relay</p>
            <p className="text-[13px] leading-snug text-muted-foreground">{ORGANIZATION.name}</p>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl leading-tight font-bold text-ink">{title}</h1>
          {children}
        </div>
        {/* A plain link, not next/link: sign-in is a route handler that
            redirects to the identity provider. */}
        <a href="/auth/login" className={buttonVariants({ variant: "dark", size: "touch" })}>
          Sign in
        </a>
      </div>
    </main>
  );
}
