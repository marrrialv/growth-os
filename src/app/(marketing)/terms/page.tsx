import type { Metadata } from "next";
import { LegalPage, SupportEmail } from "@/components/marketing/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Terms of Service", description: "The terms for using Growth OS." };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>These terms are an agreement between you and {LEGAL.company} ({LEGAL.address}), which runs Growth OS. By creating an account or using the service, you accept them. If you use Growth OS for a business, you confirm you&apos;re allowed to accept on its behalf.</p>

      <h2>Your account</h2>
      <p>You must be at least 18. Keep your login details safe, and tell us if you think someone else has used your account. You&apos;re responsible for what happens in your account and in workspaces you own, including what people you invite do there.</p>

      <h2>What Growth OS does</h2>
      <p>Growth OS helps you understand and plan the growth of your business. It reads public web pages you point it to, works with information you provide, and uses AI to produce analysis, drafts and recommendations.</p>
      <p>It doesn&apos;t publish content, send messages to your customers, or change your advertising. You decide what to use, and you do it yourself.</p>

      <h2>AI output can be wrong</h2>
      <p>AI can make mistakes, miss things or state something with more confidence than it deserves. Growth OS labels what is checked and what is assumed, but those labels can be wrong too. Review everything before you rely on it or publish it.</p>
      <p>Nothing in Growth OS is legal, financial, tax or other professional advice. We don&apos;t promise any particular result, including more customers, revenue or traffic. You&apos;re responsible for making sure what you publish is accurate and lawful, including any claims in your advertising.</p>

      <h2>Your content</h2>
      <p>What you put into Growth OS stays yours, and so does the output produced for you, as far as the law allows. Similar businesses may receive similar output. You give us permission to store and process your content only as needed to run the service, including sending it to the providers listed in our <a href="/privacy">Privacy Policy</a>.</p>
      <p>You confirm you have the right to use what you upload, and to share the personal information it contains.</p>

      <h2>Acceptable use</h2>
      <p>Don&apos;t use Growth OS to:</p>
      <ul>
        <li>Break the law or infringe other people&apos;s rights.</li>
        <li>Create deceptive marketing, fake reviews or fake testimonials.</li>
        <li>Send spam, or create harmful or abusive content.</li>
        <li>Get around access limits on websites, or try to reach pages that aren&apos;t public.</li>
        <li>Attack, overload or probe the service, or get around its plan limits and security.</li>
        <li>Resell the service without our written permission.</li>
      </ul>

      <h2>Connected services</h2>
      <p>If you connect a service like Stripe or Google Analytics, you give us permission to read data from it on your behalf. Connections are read-only. Your use of those services stays subject to their own terms. You can disconnect at any time.</p>

      <h2>Plans and payment</h2>
      <p>Paid plans renew automatically each month until cancelled, and are billed through Stripe. Each plan includes monthly allowances such as AI credits, which reset each month and don&apos;t roll over. Where a free trial is offered, you&apos;ll be charged when it ends unless you cancel first.</p>
      <p>You can cancel in Settings under Subscription. You keep your plan until the end of the paid period, then move to the Free plan. Refunds: {LEGAL.refunds}. We&apos;ll tell you before changing prices for an existing subscription. If a payment fails and isn&apos;t resolved, we may move your workspace to the Free plan.</p>

      <h2>Ending your use</h2>
      <p>You can delete your account or a workspace at any time in Settings. Deletion is permanent. We may suspend or close accounts that break these terms or put the service or other people at risk, and we&apos;ll tell you where we reasonably can.</p>

      <h2>Availability</h2>
      <p>We work to keep Growth OS running and your data safe, but we provide it as it is and can&apos;t promise it will always be available or error-free. Keep your own copies of anything important. Features may change over time.</p>

      <h2>Liability</h2>
      <p>To the extent the law allows, we aren&apos;t liable for indirect or consequential losses, such as lost profits, revenue or data, and our total liability is limited to what you paid us in the 12 months before the claim. Nothing here limits rights that can&apos;t legally be limited, including consumer rights where you live.</p>

      <h2>Changes</h2>
      <p>We may update these terms. If a change is significant, we&apos;ll tell you before it takes effect. Continuing to use Growth OS after that means you accept the new terms.</p>

      <h2>Governing law</h2>
      <p>These terms are governed by the laws of {LEGAL.jurisdiction}, and disputes go to its courts, unless the law where you live gives you a different right.</p>

      <h2>Contact</h2>
      <p>Questions about these terms: <SupportEmail />.</p>
    </LegalPage>
  );
}
