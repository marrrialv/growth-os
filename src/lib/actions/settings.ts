"use server";

import { contactLine } from "@/lib/legal";
import { releaseWorkspaceResources } from "@/lib/workspace-cleanup";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { LOCAL_SESSION_COOKIE, localChangePassword, localDeleteUser } from "@/lib/auth/local";
import { getAdminDb, getUserDb } from "@/lib/db";
import { isSupabaseConfigured, publicEnv, serverEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ActionError } from "@/lib/workspace";
import { type ActionResult, safely } from "./result";

export type Preferences = {
  emailAuditReady?: boolean;
  inAppNotifications?: boolean;
  startPage?: string;
};

async function requireUser() {
  const user = await getSessionUser();
  if (!user) throw new ActionError("Please sign in again.");
  return user;
}

export async function updateProfile(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const user = await requireUser();
    const input = z.object({ full_name: z.string().trim().min(1, "Enter your name.").max(120) }).parse(raw);
    const db = await getUserDb(user.id);
    await db.update("profiles", { id: user.id }, input);
    revalidatePath("/app", "layout");
    return undefined;
  });
}

export async function updatePreferences(raw: unknown): Promise<ActionResult> {
  return safely(async () => {
    const user = await requireUser();
    const input = z.object({
      emailAuditReady: z.boolean().optional(),
      inAppNotifications: z.boolean().optional(),
      startPage: z.enum(["/app", "/app/tasks", "/app/planner", "/app/strategist"]).optional(),
    }).parse(raw);
    const db = await getUserDb(user.id);
    const profile = await db.one<{ preferences: Preferences }>("profiles", { id: user.id });
    await db.update("profiles", { id: user.id }, { preferences: { ...profile?.preferences, ...input } });
    revalidatePath("/app/settings");
    return undefined;
  });
}

export async function changePassword(password: string): Promise<ActionResult> {
  return safely(async () => {
    const user = await requireUser();
    const parsed = z.string().min(8, "Use at least 8 characters.").max(200).parse(password);
    if (isSupabaseConfigured) {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.updateUser({ password: parsed });
      if (error) throw new ActionError("We couldn't change your password. Try logging in again first.");
    } else {
      await localChangePassword(user.id, parsed);
    }
    return undefined;
  });
}

export async function deleteAccount(confirmation: string): Promise<ActionResult> {
  const result = await safely(async () => {
    const user = await requireUser();
    if (confirmation.trim().toLowerCase() !== user.email.toLowerCase()) throw new ActionError("Type your email address to confirm.");
    // Workspaces owned by the user cascade with the account, but their billing and files don't.
    const owned = await getAdminDb().select<{ workspace_id: string }>("workspace_members", { where: { user_id: user.id, role: "owner" }, columns: ["workspace_id"] });
    for (const { workspace_id } of owned) await releaseWorkspaceResources(workspace_id);
    if (isSupabaseConfigured) {
      const key = serverEnv().supabaseServiceRoleKey;
      if (!key) throw new ActionError("Account deletion isn't configured on this server.");
      const admin = createClient(publicEnv.supabaseUrl, key, { auth: { persistSession: false } });
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) throw new ActionError(`We couldn't delete your account. ${contactLine()}`);
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } else {
      await getAdminDb().remove("profiles", { id: user.id });
      await localDeleteUser(user.id);
      (await cookies()).delete(LOCAL_SESSION_COOKIE);
    }
    return undefined;
  });
  if (result.ok) redirect("/");
  return result;
}
