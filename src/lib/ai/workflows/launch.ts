import "server-only";
import { z } from "zod";
import { LaunchPathOutput } from "../schemas";
import { BASE_RULES, describe, newId, saveAsset } from "../shared";
import { defineWorkflow } from "../types";
import { addDays, isoDate, truncate } from "@/lib/utils";

const Input = z.object({
  status: z.enum(["idea", "building", "ready", "launched"]).default("building"),
  hoursPerWeek: z.string().trim().max(60).default(""),
  budget: z.string().trim().max(120).default(""),
  worry: z.string().trim().max(1000).default(""),
});

const STATUS_TEXT: Record<z.infer<typeof Input>["status"], string> = {
  idea: "They only have an idea so far.",
  building: "They're still building the product or service.",
  ready: "It's ready, or nearly ready, but nobody knows about it yet.",
  launched: "It's live, but they have few or no customers.",
};

/** A real, useful beginner roadmap for when no AI provider is configured. It's general, and labeled as such. */
function templatePath(input: z.infer<typeof Input>, b: ReturnType<typeof describe>): z.infer<typeof LaunchPathOutput> {
  return {
    title: `Your first 30 days of marketing, ${b.name}`,
    reassurance: "Feeling lost here is normal. Nobody is born knowing this, and you don't need to do it all at once, just the next step.",
    summary: "This is a general starter path, built from your profile. It gets you from nothing to talking with real people. Add an API key for a path written around your business.",
    phases: [
      {
        name: "Get clear",
        goal: "Be able to say what you do in one sentence.",
        steps: [
          {
            title: "Write one sentence that says what you do and who it's for",
            explanation: "Marketers call this positioning. It just means being clear about who you help and how.",
            why_it_matters: "Everything you post later comes from this sentence. If people can't repeat it, they won't remember you.",
            exact_steps: ["Finish this sentence: \"I help [who] to [get what result] by [how].\"", "Say it out loud to a friend, then ask them to repeat it back", "Rewrite it using their words if they got it wrong"],
            time_needed: "30 minutes",
            done_when: "A friend can explain what you do without your help.",
            related_module: "launch",
            due_in_days: 2,
            terms: [{ term: "Positioning", meaning: "How you describe who you're for and why they should pick you." }],
          },
          {
            title: `Talk to 5 people who might want this (${b.audience})`,
            explanation: "Before you spend time on marketing, hear in their own words what they struggle with.",
            why_it_matters: "The exact words they use become your best marketing copy. You can't guess them.",
            exact_steps: ["List 5 people you know, or can find online, who fit", "Send: \"I'm working on something for [who]. Could I ask you 3 quick questions?\"", "Ask: What's hardest about [problem]? What have you tried? What did you dislike about it?", "Write down their exact words"],
            time_needed: "2 to 3 hours over the week",
            done_when: "You have notes from 5 conversations.",
            related_module: "launch",
            due_in_days: 7,
            terms: [],
          },
        ],
      },
      {
        name: "Get ready to be found",
        goal: "Have one place to send people.",
        steps: [
          {
            title: "Make one simple page",
            explanation: "A single page that says what you do and what to do next. It doesn't need to be a full website.",
            why_it_matters: "When someone is curious, they need somewhere to go.",
            exact_steps: ["Put your one sentence at the top", "List 3 things people get from you", "Add one button: sign up, book a call, or join the waitlist"],
            time_needed: "2 hours",
            done_when: "You can send someone a link.",
            related_module: "conversion",
            due_in_days: 11,
            terms: [{ term: "Landing page", meaning: "A single web page with one purpose, such as getting signups." }],
          },
          {
            title: "Pick one platform, only one",
            explanation: "Choose the one place where your people already spend time.",
            why_it_matters: "One platform done well beats five done badly, and it's the only way this stays manageable.",
            exact_steps: ["Ask the 5 people you spoke to where they spend time online", "Pick the most common answer", "Create your profile, and put your one sentence and your link in the bio"],
            time_needed: "1 hour",
            done_when: "Your profile is live.",
            related_module: "content",
            due_in_days: 13,
            terms: [],
          },
        ],
      },
      {
        name: "Start showing up",
        goal: "Publish your first posts, and find your first customers.",
        steps: [
          {
            title: "Publish your first 3 posts",
            explanation: "Use the Content Planner. It tells you what to post, what to film or design, and exactly what to write.",
            why_it_matters: "You learn more from three real posts than from a month of planning.",
            exact_steps: ["Open the Content Planner, and generate a plan for your platform", "Make the first post, following the shot list", "Publish it, even if it feels imperfect", "Do the same for posts 2 and 3"],
            time_needed: "About 2 hours",
            done_when: "Three posts are live.",
            related_module: "content",
            due_in_days: 20,
            terms: [],
          },
          {
            title: "Personally invite your first 10 people",
            explanation: "Your first customers rarely come from posts. They come from you asking.",
            why_it_matters: "A personal message from you works far better than waiting to be discovered.",
            exact_steps: ["List 10 people or small groups who might want this", "Send each a short personal message, not a copy-paste", "Ask for their honest opinion, not just a sale", "Write down what they say"],
            time_needed: "2 hours",
            done_when: "You've messaged 10 people.",
            related_module: "launch",
            due_in_days: 25,
            terms: [],
          },
          {
            title: "Look at what happened, and pick your next move",
            explanation: "Check which post or message got the best response, and do more of that.",
            why_it_matters: "This is all marketing is: try something, see what happens, then adjust.",
            exact_steps: ["Note how many people visited, replied or signed up", "Enter those numbers in Analytics", "Ask the Strategist what to do next"],
            time_needed: "30 minutes",
            done_when: "You know your next step.",
            related_module: "analytics",
            due_in_days: 30,
            terms: [],
          },
        ],
      },
    ],
    ignore_for_now: [
      { thing: "Paid ads", why: "Ads spend money faster than you can learn. Wait until you know what people respond to." },
      { thing: "Being on every platform", why: "One is plenty for now." },
      { thing: "A perfect logo or brand", why: "Nobody buys because of your logo at this stage." },
      { thing: "SEO and email automation", why: "Both are useful later, once people already want what you offer." },
    ],
    assumptions: [`Your starting point: ${STATUS_TEXT[input.status]}`, "No AI provider is configured, so this is a general path rather than one written for your business."],
  };
}

export const launchPath = defineWorkflow({
  id: "launch_path",
  label: "Launch path",
  module: "launch",
  credits: 4,
  feature: "launch_path",
  effort: "high",
  maxTokens: 24000,
  scopes: ["profile", "knowledge", "goals", "audit", "documents"],
  stages: ["Reading about what you're building", "Working out what matters first", "Writing your steps in plain English", "Adding them to your tasks"],
  input: Input,
  output: LaunchPathOutput,
  system: `${BASE_RULES}

Task: Someone is launching a business, app or service. They know nothing about marketing, have no idea where to start, and feel lost. Write the roadmap you'd give a friend.
- Treat them as a complete beginner, even if some details suggest otherwise. Use no marketing jargon without explaining it in terms.
- Be concrete and specific to what they're building. "Post on Instagram" is too vague. Say what to do, where, and the exact words where it helps.
- Fewer steps are better: 6 to 10 across 2 to 4 phases, in the right order, sized to their available time.
- exact_steps are so literal that they can't get stuck. Include message templates to copy where useful.
- Every step has a clear done_when, so they get to feel finished.
- ignore_for_now is as important as the steps. Name what they feel they should do but can safely skip, and say why.
- related_module points to where Growth OS helps: content for what to post, conversion for their page, marketing for copy, strategist for questions, analytics for numbers, launch if there's no better fit.
- Be warm and honest. Never promise customers or results.
- due_in_days is a whole number from today.`,
  prompt: (input) =>
    [
      `Where they are: ${STATUS_TEXT[input.status]}`,
      input.hoursPerWeek && `Time available: ${input.hoursPerWeek} a week`,
      input.budget && `Budget: ${input.budget}`,
      input.worry && `What worries them most: ${input.worry}`,
      `Today is ${isoDate()}.`,
    ].filter(Boolean).join("\n"),
  fallback: (input, _e, { business }) => templatePath(input, describe(business)),
  persist: async (output, input, _e, env) => {
    const [project] = await env.db.insert<{ id: string }>("projects", {
      workspace_id: env.workspaceId,
      name: "Launch Path",
      description: output.summary,
    });
    const today = new Date();
    const phases = [];
    for (const phase of output.phases) {
      const steps = [];
      for (const step of phase.steps) {
        const [task] = await env.db.insert<{ id: string }>("tasks", {
          workspace_id: env.workspaceId,
          project_id: project.id,
          title: truncate(step.title, 300),
          description: [step.explanation, `How:\n${step.exact_steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}`].join("\n\n"),
          priority: "high",
          due_date: isoDate(addDays(today, Math.max(0, Math.round(step.due_in_days)))),
          related_module: step.related_module,
          expected_outcome: step.done_when,
          created_by: env.userId,
        });
        steps.push({ ...step, task_id: task.id });
      }
      phases.push({ ...phase, steps });
    }
    const id = newId();
    const content = { ...output, phases, project_id: project.id };
    await saveAsset(env.db, env, { id, module: "launch", asset_type: "launch_path", title: output.title, content, inputs: input });
    return { id, href: `/app/launch?asset=${id}`, output: content, notify: { title: "Your Launch Path is ready", body: "Start with the first step." } };
  },
});
