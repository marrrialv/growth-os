import { createHash } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { InviteAccept } from "@/components/app/invite-accept";
import { Sprout } from "@/components/sprout";
import { buttonVariants } from "@/components/ui/button";
import { getSessionUser } from "@/lib/auth";
import { getAdminDb } from "@/lib/db";
import { isPast } from "@/lib/utils";

export const metadata: Metadata = { title: "Workspace invitation", robots: { index: false } };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const admin = getAdminDb();
  const invite = await admin.one<{ workspace_id: string; email: string; role: string; expires_at: string; accepted_at: string | null }>("workspace_invites", { token_hash: createHash("sha256").update(token).digest("hex") });
  const valid = invite && !invite.accepted_at && !isPast(invite.expires_at);
  const workspace = valid ? await admin.one<{ name: string }>("workspaces", { id: invite.workspace_id }) : null;
  const user = valid ? await getSessionUser() : null;
  const next = encodeURIComponent(`/invite/${token}`);

  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div className="panel w-full max-w-md p-7 text-center">
        <Sprout size={64} mood={valid ? "happy" : "think"} className="mx-auto" />
        {!valid || !workspace ? (
          <>
            <h1 className="display mt-4 text-[1.75rem]">This invitation isn&apos;t valid</h1>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">It may have expired or already been used. Ask the person who invited you to send a new one.</p>
            <Link href="/" className={buttonVariants({ variant: "outline", className: "mt-5" })}>Go to Growth OS</Link>
          </>
        ) : (
          <>
            <h1 className="display mt-4 text-[1.75rem]">Join {workspace.name}</h1>
            <p className="text-muted-foreground mt-2 text-sm leading-relaxed">You&apos;ve been invited as {invite.role === "admin" ? "an admin" : `a ${invite.role}`}. This invitation is for {invite.email}.</p>
            {user ? (
              user.email.toLowerCase() === invite.email.toLowerCase() ? (
                <InviteAccept token={token} />
              ) : (
                <p className="bg-amber-soft text-amber-ink mt-5 rounded-lg px-3 py-2 text-[0.8125rem] leading-snug">You&apos;re signed in as {user.email}. Log out, then open this link again with {invite.email}.</p>
              )
            ) : (
              <div className="mt-5 flex flex-col gap-2">
                <Link href={`/signup?next=${next}`} className={buttonVariants()}>Create an account</Link>
                <Link href={`/login?next=${next}`} className={buttonVariants({ variant: "outline" })}>I already have an account</Link>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
