"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { changelogFor } from "./changelog";

const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";
const SEEN_KEY = "hn:whats-new:seen";

/** After an update, once: what's new in this version. A first install only remembers the version. */
export function WhatsNewDialog() {
  const [open, setOpen] = useState(false);
  const entry = changelogFor(APP_VERSION);

  useEffect(() => {
    if (!APP_VERSION) return;
    const seen = window.localStorage.getItem(SEEN_KEY);
    window.localStorage.setItem(SEEN_KEY, APP_VERSION);
    // Shown from an effect on purpose: localStorage is only readable in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (seen && seen !== APP_VERSION && entry) setOpen(true);
  }, [entry]);

  if (!entry) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>What&apos;s new in {entry.version}</DialogTitle>
          <DialogDescription>The app has been updated.</DialogDescription>
        </DialogHeader>
        <ul className="max-h-[50vh] space-y-2.5 overflow-y-auto">
          {entry.items.map((item) => (
            <li key={item.title} className="flex gap-3">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
              <div>
                <p className="text-sm font-semibold">{item.title}</p>
                {item.detail ? <p className="text-xs text-muted-foreground">{item.detail}</p> : null}
              </div>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button variant="outline" render={<Link href="/updates" />} nativeButton={false} onClick={() => setOpen(false)}>
            All updates
          </Button>
          <Button type="button" onClick={() => setOpen(false)}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
