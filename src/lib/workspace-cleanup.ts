import "server-only";
import { getStripe } from "@/lib/billing/stripe";
import { getAdminDb } from "@/lib/db";
import { isStripeConfigured } from "@/lib/env";
import { removeFile } from "@/lib/storage";

/**
 * What a database cascade can't do when a workspace goes away: stop billing and remove
 * stored files. Billing failure stops the deletion, so nobody keeps paying for something
 * that's gone. File failures don't, because they can be cleaned up later.
 */
export async function releaseWorkspaceResources(workspaceId: string) {
  const admin = getAdminDb();
  const subscription = await admin.one<{ stripe_subscription_id: string | null }>("subscriptions", { workspace_id: workspaceId });
  if (subscription?.stripe_subscription_id && isStripeConfigured()) {
    await getStripe().subscriptions.cancel(subscription.stripe_subscription_id);
  }
  const files = await admin.select<{ storage_path: string }>("uploaded_files", { where: { workspace_id: workspaceId }, columns: ["storage_path"] });
  const results = await Promise.allSettled(files.map((f) => removeFile(f.storage_path)));
  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed) console.error(`Could not remove ${failed} stored files for workspace ${workspaceId}.`);
}
