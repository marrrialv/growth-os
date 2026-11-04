import "server-only";
import { Resend } from "resend";
import { publicEnv, serverEnv } from "@/lib/env";

/** Transactional email through Resend. Without RESEND_API_KEY, messages are logged in development and skipped. */
export async function sendEmail(message: { to: string; subject: string; text: string }) {
  const { resendApiKey, emailFrom } = serverEnv();
  if (!resendApiKey) {
    if (process.env.NODE_ENV !== "production") console.info(`[email skipped: no RESEND_API_KEY] ${message.subject}`);
    return;
  }
  try {
    await new Resend(resendApiKey).emails.send({ from: emailFrom, ...message });
  } catch (error) {
    // Email is never worth failing the user's action over.
    console.error("Email failed:", error);
  }
}

export function welcomeEmail(name: string) {
  return {
    subject: "Welcome to Growth OS",
    text: `Hi ${name || "there"},\n\nYour account is ready. The most useful first step is a website audit, which gives every other module real observations to work from.\n\n${publicEnv.appUrl}/app/intelligence\n\nGrowth OS`,
  };
}
