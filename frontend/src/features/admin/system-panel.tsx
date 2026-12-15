"use client";

import { BackendStatus } from "@/components/app-shell/backend-status";
import { LoadError, LoadingBlock } from "@/components/common/query-state";
import { StatusDot } from "@/components/common/status-dot";

import { useSystem } from "./use-admin";

function OnOff({ on, onText, offText }: { on: boolean; onText: string; offText: string }) {
  return on ? (
    <StatusDot tone="ok">{onText}</StatusDot>
  ) : (
    <StatusDot tone="warn">{offText}</StatusDot>
  );
}

/** Which models and services this deployment uses. Settings are changed in its configuration, not here. */
export function SystemPanel() {
  const system = useSystem();

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="system-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="system-heading" className="text-lg font-bold text-ink">
            AI and services
          </h2>
          <p className="text-[15px] text-muted-foreground">
            Set in the backend’s configuration. Keys and passwords are never shown.
          </p>
        </div>
        {system.isPending ? (
          <LoadingBlock label="Loading the configuration" />
        ) : system.isError ? (
          <LoadError onRetry={() => void system.refetch()} retrying={system.isFetching}>
            The configuration could not be loaded.
          </LoadError>
        ) : (
          <dl className="grid grid-cols-[minmax(0,14rem)_1fr] gap-x-6 gap-y-3 text-[15px] max-sm:grid-cols-1">
            <dt className="font-semibold text-ink">Chat model</dt>
            <dd className="text-ink-2">{system.data.chatModel ?? "None: Copilot shows documents without writing answers"}</dd>
            <dt className="font-semibold text-ink">Embedding model</dt>
            <dd className="text-ink-2">{system.data.embeddingModel ?? "None: search uses keywords only"}</dd>
            <dt className="font-semibold text-ink">Model endpoint</dt>
            <dd className="break-all text-ink-2">{system.data.modelEndpointHost ?? "Not set"}</dd>
            <dt className="font-semibold text-ink">Model prices</dt>
            <dd>
              <OnOff
                on={system.data.modelPricesConfigured}
                onText="Set: analytics shows AI cost"
                offText="Not set: analytics shows tokens without a cost"
              />
            </dd>
            <dt className="font-semibold text-ink">Document storage</dt>
            <dd>
              <OnOff on={system.data.documentStorage} onText="On" offText="Off: documents cannot be uploaded" />
            </dd>
            <dt className="font-semibold text-ink">Background processing</dt>
            <dd>
              <OnOff
                on={system.data.backgroundProcessing}
                onText="On"
                offText="Off: uploads are kept but not processed"
              />
            </dd>
          </dl>
        )}
      </section>
      <BackendStatus />
    </div>
  );
}
