"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useAppUpdate } from "./useAppUpdate";

/** Top of every page in the desktop app while a newer version downloads or waits to be installed. */
export function UpdateBanner() {
  const { state, install, isDesktop } = useAppUpdate();
  if (!isDesktop || !state || (state.status !== "downloading" && state.status !== "ready")) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-primary/20 bg-primary/10 px-4 py-2 text-sm">
      {state.status === "downloading" ? (
        <>
          <span className="font-medium">New version {state.latest} is downloading... {state.progress}%</span>
          <div className="h-1.5 w-40 overflow-hidden rounded-full bg-primary/15">
            <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${state.progress}%` }} />
          </div>
        </>
      ) : (
        <>
          <span className="font-medium">New version {state.latest} is ready. Update now to get the latest changes.</span>
          <Button type="button" size="sm" onClick={() => void install()}>
            Restart and update
          </Button>
          <span className="text-xs text-muted-foreground">Or it installs when you close the app.</span>
        </>
      )}
      <Link href="/updates" className="ml-auto text-xs font-medium text-primary hover:underline">
        Updates
      </Link>
    </div>
  );
}
