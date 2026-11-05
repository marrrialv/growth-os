"use client";

import { Link2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { createShareLink, revokeShareLinks } from "@/lib/actions/team";
import { CopyButton, toastAction } from "./primitives";

/** Creates a read-only link to one report, for a client or colleague outside the workspace. */
export function ShareButton({ entityType, entityId, className }: { entityType: "audit" | "competitor_report" | "asset"; entityId: string; className?: string }) {
  const [link, setLink] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        className={className}
        disabled={pending}
        onClick={() =>
          start(async () => {
            const { ok, data } = await toastAction(createShareLink(entityType, entityId));
            if (ok && data) setLink(data.link);
          })
        }
      >
        <Link2 /> Share
      </Button>
      <Dialog open={Boolean(link)} onOpenChange={(open) => !open && setLink(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Read-only link</DialogTitle></DialogHeader>
          <p className="text-muted-foreground text-[0.8125rem] leading-relaxed">Anyone with this link can read this one report for 30 days, without an account. They can&apos;t see anything else in your workspace.</p>
          <div className="flex items-center gap-2">
            <Input aria-label="Share link" readOnly value={link ?? ""} onFocus={(e) => e.target.select()} />
            <CopyButton text={link ?? ""} />
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const { ok } = await toastAction(revokeShareLinks(entityType, entityId), "All links to this report were turned off");
                  if (ok) setLink(null);
                })
              }
            >
              Turn off all links to this report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
