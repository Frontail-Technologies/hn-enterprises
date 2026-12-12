"use client";

import { useCallback, useEffect, useState } from "react";

/** The desktop app's update state (electron/updater.js). */
export type AppUpdateState = {
  current: string;
  latest: string | null;
  status: "idle" | "checking" | "up-to-date" | "downloading" | "ready" | "error";
  progress: number;
  error: string | null;
  checkedAt: string | null;
  installerUrl: string | null;
};

export type UpdateBridge = {
  get: () => Promise<AppUpdateState>;
  check: () => Promise<AppUpdateState>;
  install: () => Promise<boolean>;
  onChange: (callback: (state: AppUpdateState) => void) => () => void;
};

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";
const FEED = `${(process.env.NEXT_PUBLIC_API_URL || "http://localhost:3005/api").replace(/\/api\/?$/, "")}/desktop-updates/`;

const newer = (a: string, b: string) => {
  const x = a.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  const y = b.split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

/** In a browser (not the desktop app): read the feed to show the latest version and its installer link. */
async function readFeed(): Promise<AppUpdateState> {
  const base: AppUpdateState = { current: APP_VERSION, latest: null, status: "checking", progress: 0, error: null, checkedAt: null, installerUrl: null };
  try {
    const response = await fetch(`${FEED}latest.yml`, { cache: "no-store" });
    if (!response.ok) throw new Error(`the update server answered ${response.status}`);
    const text = await response.text();
    const latest = text.match(/^version:\s*['"]?([^'"\r\n]+)/m)?.[1]?.trim() ?? null;
    if (!latest) throw new Error("the update server lists no version");
    const file = text.match(/^\s*-\s*url:\s*['"]?([^'"\r\n]+?)['"]?\s*$/m)?.[1]?.trim();
    return { ...base, latest, installerUrl: file ? `${FEED}${encodeURIComponent(file)}` : null, status: latest && newer(latest, APP_VERSION) ? "idle" : "up-to-date", checkedAt: new Date().toISOString() };
  } catch (error) {
    return { ...base, status: "error", error: error instanceof Error ? error.message : "Could not reach the update server" };
  }
}

/** Update state + actions; `isDesktop` false in a browser (no in-app install there). */
export function useAppUpdate() {
  const [state, setState] = useState<AppUpdateState | null>(null);
  const bridge = typeof window === "undefined" ? undefined : window.hnDesktop?.update;

  useEffect(() => {
    let alive = true;
    if (bridge) {
      void bridge.get().then((next) => alive && setState(next));
      const off = bridge.onChange((next) => setState(next));
      return () => {
        alive = false;
        off();
      };
    }
    void readFeed().then((next) => alive && setState(next));
    return () => {
      alive = false;
    };
  }, [bridge]);

  const check = useCallback(async () => {
    if (bridge) setState(await bridge.check());
    else {
      setState((previous) => (previous ? { ...previous, status: "checking" } : previous));
      setState(await readFeed());
    }
  }, [bridge]);

  const install = useCallback(() => bridge?.install(), [bridge]);

  return { state, check, install, isDesktop: Boolean(bridge) };
}
