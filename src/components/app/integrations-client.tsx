"use client";

import { AlertCircle, Cable, CheckCircle2, Clock, ExternalLink, RefreshCw, Unplug } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { registerIntegrationInterest } from "@/lib/actions/library";
import { connectStripe, disconnectIntegration, syncNow } from "@/lib/actions/platform";
import { INTEGRATIONS, type IntegrationDef } from "@/lib/integrations/catalog";
import { cn } from "@/lib/utils";
import { ConfirmDialog, ErrorNote, Field, TimeAgo, toastAction } from "./primitives";

export type IntegrationRow = { provider: string; status: string; account_label: string; last_sync_at: string | null; last_error: string };
export type SyncRun = { id: string; provider: string; status: string; records: number; error: string; started_at: string };

export function IntegrationsClient({
  rows,
  runs,
  configured,
  canManage,
  error,
  connected,
  showSetup,
}: {
  /** Names the missing server settings during development. People using a live product just see it isn't available. */
  showSetup: boolean;
  rows: IntegrationRow[];
  runs: SyncRun[];
  /** Which integrations this server has the required credentials for. */
  configured: Record<string, boolean>;
  canManage: boolean;
  error: string | null;
  connected: string | null;
}) {
  const available = INTEGRATIONS.filter((i) => i.status === "available");
  const planned = INTEGRATIONS.filter((i) => i.status === "planned");
  const isConnected = (id: string) => ["connected", "error", "syncing"].includes(rows.find((r) => r.provider === id)?.status ?? "");
  const live = available.filter((i) => isConnected(i.id));
  const notLive = available.filter((i) => !isConnected(i.id));
  return (
    <div className="space-y-7">
      {error && <ErrorNote message={error} />}
      {connected && <p className="bg-forest-soft text-forest-ink rounded-lg px-3.5 py-2.5 text-[0.8125rem]" role="status">{connected} is connected.</p>}
      <p className="text-muted-foreground max-w-3xl text-[0.8125rem] leading-relaxed">
        Connections are read-only. Growth OS imports your numbers, and can&apos;t change anything, publish content, send messages or spend money in these services.
      </p>

      <section>
        <h2 className="section-label mb-2 px-1">Connected <span className="tabular-nums">({live.length})</span></h2>
        {live.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed px-4 py-6 text-center text-[0.8125rem]">Nothing connected yet. Your charts use manually entered numbers and CSV imports until you connect a service below.</p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {live.map((def) => <ConnectedCard key={def.id} def={def} row={rows.find((r) => r.provider === def.id)!} runs={runs.filter((r) => r.provider === def.id)} canManage={canManage} />)}
          </ul>
        )}
      </section>

      <section>
        <h2 className="section-label mb-2 px-1">Ready to connect</h2>
        <ul className="grid gap-3 md:grid-cols-2">
          {notLive.map((def) => <AvailableCard key={def.id} def={def} ready={configured[def.id]} canManage={canManage} showSetup={showSetup} />)}
        </ul>
      </section>

      <section>
        <h2 className="section-label mb-2 px-1">Planned, not available yet</h2>
        <PlannedList planned={planned} interested={rows.map((r) => r.provider)} canManage={canManage} />
      </section>
    </div>
  );
}

function ConnectedCard({ def, row, runs, canManage }: { def: IntegrationDef; row: IntegrationRow; runs: SyncRun[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [history, setHistory] = useState(false);
  const [reconnect, setReconnect] = useState(false);
  const failed = row.status === "error";
  return (
    <li className="panel p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium">
            {failed ? <AlertCircle className="text-destructive size-3.5" /> : <CheckCircle2 className="text-primary size-3.5" />}
            {def.name}
          </p>
          <p className="text-muted-foreground truncate text-xs">{row.account_label || def.category}</p>
        </div>
        <span className={cn("rounded-md px-1.5 py-0.5 text-[0.6875rem] font-medium", failed ? "bg-clay-soft text-clay-ink" : "bg-forest-soft text-forest-ink")}>{failed ? "Needs attention" : "Connected"}</span>
      </div>
      {failed && row.last_error && <p className="text-destructive mt-2 text-xs leading-snug">{row.last_error}</p>}
      <p className="text-muted-foreground mt-2 flex items-center gap-1 text-xs"><Clock className="size-3" /> {row.last_sync_at ? <>Last synced <TimeAgo date={row.last_sync_at} /></> : "Not synced yet"}</p>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {canManage && (
          <Button size="sm" variant="outline" disabled={pending} onClick={() => start(async () => { const { ok, data } = await toastAction(syncNow(def.id)); if (ok) { toastDone(data?.records ?? 0); router.refresh(); } })}><RefreshCw className={cn(pending && "animate-spin")} /> Sync now</Button>
        )}
        {failed && canManage && <Button size="sm" variant="outline" onClick={() => setReconnect(true)}>Reconnect</Button>}
        <Button size="sm" variant="ghost" onClick={() => setHistory((v) => !v)} aria-expanded={history}>History</Button>
        {canManage && <Button size="sm" variant="ghost" onClick={() => setConfirm(true)}><Unplug /> Disconnect</Button>}
      </div>
      {history && (
        runs.length === 0 ? <p className="text-muted-foreground mt-2 text-xs">No syncs yet.</p> : (
          <ul className="mt-2 divide-y border-t text-xs">
            {runs.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-1.5">
                <span className={cn(r.status === "failed" && "text-destructive")}>{r.status === "failed" ? r.error || "Failed" : `${r.records} value${r.records === 1 ? "" : "s"} imported`}</span>
                <span className="text-muted-foreground shrink-0"><TimeAgo date={r.started_at} /></span>
              </li>
            ))}
          </ul>
        )
      )}
      <ConnectDialog def={def} open={reconnect} onOpenChange={setReconnect} />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Disconnect ${def.name}?`}
        body="Your stored credentials are deleted. Numbers already imported stay, and remain labeled with their source."
        confirmLabel="Disconnect"
        onConfirm={async () => {
          const { ok } = await toastAction(disconnectIntegration(def.id), "Disconnected");
          if (ok) router.refresh();
        }}
      />
    </li>
  );
}

function toastDone(records: number) {
  toast.success(`Synced ${records} value${records === 1 ? "" : "s"}`);
}

function AvailableCard({ def, ready, canManage, showSetup }: { def: IntegrationDef; ready: boolean; canManage: boolean; showSetup: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="panel flex flex-col p-4">
      <p className="text-sm font-medium">{def.name}</p>
      <p className="text-muted-foreground mt-0.5 flex-1 text-[0.8125rem] leading-relaxed">{def.description}</p>
      {def.provides && <p className="text-muted-foreground mt-2 text-xs">Imports: {def.provides.join(", ")}</p>}
      <div className="mt-3">
        {!ready ? (
          <p className="bg-amber-soft text-amber-ink rounded-lg px-2.5 py-1.5 text-xs leading-snug">Not set up on this server yet, so it can&apos;t be connected.{showSetup ? ` Needs ${def.env?.join(" and ")}. See the README.` : ""}</p>
        ) : canManage ? (
          <Button size="sm" onClick={() => setOpen(true)}><Cable /> Connect</Button>
        ) : (
          <p className="text-muted-foreground text-xs">Ask an owner or admin to connect this.</p>
        )}
      </div>
      <ConnectDialog def={def} open={open} onOpenChange={setOpen} />
    </li>
  );
}

function ConnectDialog({ def, open, onOpenChange }: { def: IntegrationDef; open: boolean; onOpenChange: (open: boolean) => void }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Connect {def.name}</DialogTitle></DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (def.auth === "oauth") {
              const query = new URLSearchParams(values).toString();
              // An API route that redirects to the provider, so it needs a full page load.
              // eslint-disable-next-line @next/next/no-location-assign-relative-destination
              window.location.href = `/api/integrations/${def.id}/connect?${query}`;
              return;
            }
            start(async () => {
              const { ok } = await toastAction(connectStripe(values.api_key ?? ""), `${def.name} connected`);
              if (ok) {
                onOpenChange(false);
                router.refresh();
              }
            });
          }}
        >
          {def.fields?.map((f) => (
            <Field key={f.key} label={f.label} htmlFor={`int-${f.key}`} hint={f.hint}>
              <Input id={`int-${f.key}`} type={f.secret ? "password" : "text"} autoComplete="off" placeholder={f.placeholder} value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))} required />
            </Field>
          ))}
          <p className="text-muted-foreground text-xs leading-snug">{def.auth === "oauth" ? `You'll go to ${def.name} to approve read-only access.` : "Your key is encrypted before it's stored, and is never shown again."}</p>
          <DialogFooter>
            <Button type="submit" disabled={pending}>{def.auth === "oauth" ? <><ExternalLink /> Continue</> : pending ? "Checking…" : "Connect"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PlannedList({ planned, interested, canManage }: { planned: IntegrationDef[]; interested: string[]; canManage: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <ul className="panel divide-y">
      {planned.map((def) => {
        const on = interested.includes(def.id);
        return (
          <li key={def.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span className="min-w-0">
              <span className="block text-[0.8125rem] font-medium">{def.name}</span>
              <span className="text-muted-foreground block text-xs">{def.description} Not available yet.</span>
            </span>
            {canManage && (
              <Button size="sm" variant="outline" disabled={on || pending} onClick={() => start(async () => { const { ok } = await toastAction(registerIntegrationInterest(def.id), "Noted"); if (ok) router.refresh(); })}>{on ? "Requested" : "I'd use this"}</Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
