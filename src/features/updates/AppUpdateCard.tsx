"use client";

import { ArrowClockwiseIcon, CheckCircleIcon, DownloadSimpleIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { SectionCard } from "@/components/shared/SectionCard";
import { Button } from "@/components/ui/button";
import { useAppUpdate } from "./useAppUpdate";

/** Updates page, top: this version, the latest one, and install / download. */
export function AppUpdateCard() {
  const { state, check, install, isDesktop } = useAppUpdate();
  const checking = state?.status === "checking";
  const newer = state?.status === "downloading" || state?.status === "ready" || (!isDesktop && state?.status === "idle");

  return (
    <SectionCard
      title="App update"
      action={
        <Button type="button" size="sm" variant="outline" onClick={() => void check()} disabled={checking || state?.status === "downloading"}>
          <ArrowClockwiseIcon className={checking ? "animate-spin" : undefined} /> {checking ? "Checking..." : "Check for updates"}
        </Button>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-xs text-muted-foreground">Installed version</p>
          <p className="text-lg font-semibold tabular-nums">v{state?.current ?? (process.env.NEXT_PUBLIC_APP_VERSION || "-")}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Latest version</p>
          <p className="text-lg font-semibold tabular-nums">{state?.latest ? `v${state.latest}` : "-"}</p>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-muted/30 p-3 text-sm">
        {!state || checking ? (
          <p className="text-muted-foreground">Checking the update server...</p>
        ) : state.status === "up-to-date" ? (
          <p className="flex items-center gap-2 font-medium text-emerald-700">
            <CheckCircleIcon size={18} weight="fill" /> The latest version is already installed.
          </p>
        ) : state.status === "downloading" ? (
          <div className="space-y-2">
            <p className="font-medium">Downloading version {state.latest}... {state.progress}%</p>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${state.progress}%` }} />
            </div>
          </div>
        ) : state.status === "ready" ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium">Version {state.latest} is downloaded and ready to install.</p>
            <Button type="button" onClick={() => void install()}>
              Restart and update
            </Button>
          </div>
        ) : state.status === "error" ? (
          <p className="flex items-start gap-2 text-amber-700">
            <WarningCircleIcon size={18} className="mt-0.5 shrink-0" /> Could not check for updates: {state.error}
          </p>
        ) : newer ? (
          <p className="font-medium">Version {state.latest} is available. Download the installer and run it.</p>
        ) : (
          <p className="text-muted-foreground">Not checked yet.</p>
        )}
      </div>

      {state?.installerUrl && (newer || state.status === "error") ? (
        <p className="mt-3 text-xs text-muted-foreground">
          If the update does not install by itself:{" "}
          <a href={state.installerUrl} className="inline-flex items-center gap-1 font-medium text-primary hover:underline" download>
            <DownloadSimpleIcon size={14} /> download the installer (v{state.latest})
          </a>{" "}
          and run it. Your data stays as it is.
        </p>
      ) : null}
    </SectionCard>
  );
}
