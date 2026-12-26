"use client";

import { useState } from "react";
import { CopySimpleIcon, LinkSimpleIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import { FormField } from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api-client";

const VALIDITY = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 365, label: "1 year" },
];

/**
 * Network Map → Share: a view-only link to the project's map that anyone can open without logging
 * in (lines and marks only), valid for the days chosen.
 */
export function ShareMapDialog({ projectId, projectName, onClose }: { projectId: string; projectName: string; onClose: () => void }) {
  const [days, setDays] = useState("30");
  const [link, setLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const make = async () => {
    setBusy(true);
    try {
      setLink(await apiRequest<{ url: string; expiresAt: string }>("/mdpe-lines/share-link", { method: "POST", body: JSON.stringify({ projectId, days: Number(days) }) }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't make the link");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!link) return;
    await navigator.clipboard.writeText(link.url);
    toast.success("Link copied");
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share the map</DialogTitle>
          <DialogDescription>
            A view-only link to {projectName}&apos;s Network Map: anyone with it sees the lines and marks (no login, no customer details) until it expires.
          </DialogDescription>
        </DialogHeader>
        {!link ? (
          <FormField label="Link valid for">
            <Select value={days} onValueChange={(value) => setDays(String(value ?? "30"))}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VALIDITY.map((option) => (
                  <SelectItem key={option.days} value={String(option.days)}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
        ) : (
          <div className="flex items-start gap-2">
            <FormField label="View-only link" helper={`Valid till ${link.expiresAt.slice(0, 10).split("-").reverse().join(".")}`} className="min-w-0 flex-1">
              <Input className="h-9" readOnly value={link.url} onFocus={(event) => event.currentTarget.select()} />
            </FormField>
            <Button type="button" variant="outline" className="mt-1.5 h-10" onClick={() => void copy()}>
              <CopySimpleIcon /> Copy
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {link ? "Done" : "Cancel"}
          </Button>
          {link ? (
            <Button type="button" variant="outline" render={<a href={link.url} target="_blank" rel="noreferrer" />} nativeButton={false}>
              <LinkSimpleIcon /> Open
            </Button>
          ) : (
            <Button type="button" disabled={busy} onClick={() => void make()}>
              <LinkSimpleIcon /> {busy ? "Making..." : "Make link"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
