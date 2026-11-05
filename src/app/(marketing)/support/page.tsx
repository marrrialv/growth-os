import type { Metadata } from "next";
import { LegalPage, SupportEmail } from "@/components/marketing/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Help and support", description: "How to get help with Growth OS, and answers to common questions." };

const ANSWERS: [string, React.ReactNode][] = [
  ["I forgot my password", <>Use <a href="/forgot-password">Reset your password</a>, and we&apos;ll email you a link.</>],
  ["How do I cancel my plan?", <>Go to Settings, then Subscription, then Manage billing. You keep your plan until the end of the paid period, then move to Free, and your work stays.</>],
  ["What happens when I run out of AI credits?", <>AI features pause until your allowance resets on the first of the month, or until you upgrade. Everything you&apos;ve saved stays available. Failed runs don&apos;t use credits.</>],
  ["How do I invite my team?", <>Owners and admins can invite people in Settings, under Workspace. Each invitation works once, for that email address, for 7 days.</>],
  ["Does Growth OS post or send anything for me?", <>No. It drafts content for you to review, and you publish it yourself. Automations only act inside Growth OS, and connected services are read-only.</>],
  ["How do I get my reports out?", <>Most reports and drafts have Copy and Export buttons. Audits and competitor reports can also be shared with a read-only link.</>],
  ["How do I delete my data?", <>Delete a workspace or your whole account in Settings. This is permanent, and it also stops any subscription tied to what you delete.</>],
];

export default function SupportPage() {
  return (
    <LegalPage title="Help and support">
      <p>{LEGAL.supportEmail ? <>Stuck, or something looks wrong? Email <SupportEmail />, and a person will read it.</> : <>Support contact: <SupportEmail /></>} If something broke, tell us what you were doing and which page you were on.</p>
      <h2>Common questions</h2>
      <dl>
        {ANSWERS.map(([question, answer]) => (
          <div key={question} className="mt-5">
            <dt className="font-medium">{question}</dt>
            <dd className="text-muted-foreground mt-1">{answer}</dd>
          </div>
        ))}
      </dl>
    </LegalPage>
  );
}
