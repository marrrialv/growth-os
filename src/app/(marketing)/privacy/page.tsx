import type { Metadata } from "next";
import { LegalPage, SupportEmail } from "@/components/marketing/legal-page";
import { CookieSettingsLink } from "@/components/cookie-consent";
import { LEGAL, analyticsEnabled } from "@/lib/legal";

export const metadata: Metadata = { title: "Privacy Policy", description: "What Growth OS collects, why, and the choices you have." };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>{LEGAL.company} ({LEGAL.address}) runs Growth OS and is responsible for your personal information. This explains what we collect, why, who we share it with, and the choices you have.</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, email and password. Passwords are stored only in hashed form.</li>
        <li><strong>Your business information:</strong> your business profile, goals, brand voice, personas, competitors you add, tasks, campaigns, experiments, decisions and comments.</li>
        <li><strong>Files and numbers:</strong> documents you upload, metrics you enter or import, and data read from services you connect.</li>
        <li><strong>AI activity:</strong> what you ask, what comes back, and how much was used.</li>
        <li><strong>Invitations:</strong> the email address of anyone you invite to a workspace.</li>
        <li><strong>Billing details:</strong> your plan and billing status. Stripe handles card details, and we never see or store them.</li>
        <li><strong>Technical data:</strong> IP address, which we use to limit abuse such as repeated login attempts, along with server logs and error reports.</li>
        <li><strong>Website content:</strong> public pages at addresses you give us, including competitors&apos; sites.</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To provide the service you signed up for, which is necessary to perform our contract with you.</li>
        <li>To keep it secure, prevent abuse, fix problems and control costs, which are our legitimate interests.</li>
        <li>To send messages about your account, such as password resets, invitations and finished audits.</li>
        <li>To understand how the product is used, only if you accept analytics cookies.</li>
        <li>To meet legal obligations, such as keeping tax records.</li>
      </ul>
      <p>We don&apos;t sell your personal information, and we don&apos;t use your content to train our own AI models.</p>

      <h2>Who we share it with</h2>
      <p>We use these providers to run Growth OS. They process information on our behalf:</p>
      <ul>
        <li><strong>Anthropic:</strong> AI analysis. The business context relevant to each request is sent to it, and in the Creative Studio, the images you choose for a request (product screenshots and reference posts).</li>
        <li><strong>OpenAI:</strong> only if image generation is turned on for Growth OS. A short text description of each background image, written by the AI from your carousel, is sent to it. Your uploaded images aren&apos;t.</li>
        <li><strong>Supabase:</strong> database, login and file storage.</li>
        <li><strong>Vercel:</strong> website hosting.</li>
        <li><strong>Stripe:</strong> payments.</li>
        <li><strong>Resend:</strong> email delivery.</li>
        <li><strong>Sentry:</strong> error reports, if enabled.</li>
        <li><strong>PostHog:</strong> product analytics, only if you accept.</li>
      </ul>
      <p>People in your workspace can see its contents, according to their role. If you create a share link, anyone with that link can read that one report until the link expires or you turn it off. We may also disclose information if the law requires it, or if the business is sold, in which case we&apos;ll tell you.</p>
      <p>Some providers are in other countries, including the United States. Where required, those transfers rely on legal safeguards such as standard contractual clauses.</p>

      <h2>Cookies</h2>
      <ul>
        <li><strong>Essential:</strong> keeping you logged in and remembering your active workspace. These are needed for the service, so they don&apos;t need your consent.</li>
        <li><strong>Preferences:</strong> your cookie choice and sidebar state, kept in your browser.</li>
        <li><strong>Analytics:</strong> PostHog, only after you accept. It doesn&apos;t load if you decline.</li>
      </ul>
      {analyticsEnabled && <p>You can change your choice at any time: <CookieSettingsLink />.</p>}

      <h2>How long we keep it</h2>
      <p>We keep your information while your account is active. Deleting a workspace or your account permanently removes its data and stored files from our live systems. Copies in backups are removed as backups expire, and billing records are kept as long as tax law requires. Rate-limit records containing IP addresses are removed after about a day.</p>

      <h2>Security</h2>
      <p>Each workspace&apos;s data is kept separate at the database level. Credentials for connected services are encrypted, and connections are read-only. No system is perfectly secure, and if a breach affects you, we&apos;ll tell you as the law requires.</p>

      <h2>Your choices and rights</h2>
      <p>You can correct most information directly in Growth OS, export reports, disconnect services, and delete your account in Settings. Depending on where you live, you may also have the right to access, correct, delete or move your information, or to object to or restrict how we use it. Email <SupportEmail /> and we&apos;ll respond within the time the law requires. You can also complain to your local data protection authority.</p>

      <h2>Children</h2>
      <p>Growth OS is for people aged 18 and over, and isn&apos;t directed at children.</p>

      <h2>Changes</h2>
      <p>If we make a significant change, we&apos;ll tell you before it takes effect.</p>

      <h2>Contact</h2>
      <p>Privacy questions: <SupportEmail />.</p>
    </LegalPage>
  );
}
