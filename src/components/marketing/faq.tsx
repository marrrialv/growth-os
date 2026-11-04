"use client";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const QUESTIONS = [
  ["I've never done marketing, and I don't know where to start. Is this for me?", "Yes. Tell us you're just launching, and you'll get a Launch Path: a plain-English list of what to do first, what to do next, and what you can safely ignore for now. Every marketing word gets explained, and you can use it before you have a website or a single customer."],
  ["Does it tell me what to post?", "Yes. The Content Planner gives you specific posts for your platforms: the idea, the point of view, what to photograph or film, the words for each slide or shot, a ready-to-paste caption, and a to-do list. You choose what you're comfortable making, and if you don't want to be on camera, it won't ask you to be."],
  ["Who is Growth OS for?", "People launching something new, and online businesses of most kinds: SaaS, e-commerce, digital products, agencies, creators, consultants and online services. Onboarding questions, metrics and advice adapt to you."],
  ["How does it know about my business?", "You fill in a short profile, and Growth OS can read your public website. Everything you save, including audits, goals, metrics and plans, becomes shared context, so you don't have to explain your business again in every module."],
  ["Will it promise me growth?", "No. It separates what it verified on your site from what you told it and what it's assuming, and recommendations state their assumptions and how to measure them. Results depend on your business and on doing the work."],
  ["What does it read on competitor websites?", "Only publicly available pages. If something, such as pricing, isn't published, the report says it's unavailable rather than guessing."],
  ["Where does the performance data come from?", "For now, you enter your own KPIs. Charts and comparisons are calculated from those numbers. Direct analytics integrations are planned for later."],
  ["What are credits?", "AI work uses credits from your monthly allowance. A marketing draft uses fewer than a full website audit. There's no unlimited plan, which keeps pricing predictable. Your usage is visible in settings."],
  ["Can I use it for client work?", "The Agency plan gives you separate workspaces for each client business, with isolated data and context."],
];

export function Faq() {
  return (
    <Accordion className="divide-y border-y">
      {QUESTIONS.map(([question, answer]) => (
        <AccordionItem key={question} value={question} className="border-0">
          <AccordionTrigger className="py-4 text-left text-[0.9375rem] font-medium hover:no-underline">{question}</AccordionTrigger>
          <AccordionContent className="text-muted-foreground pr-8 pb-5 text-sm leading-relaxed">{answer}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
