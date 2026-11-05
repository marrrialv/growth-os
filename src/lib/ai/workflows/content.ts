import "server-only";
import { z } from "zod";
import { ContentPlanOutput } from "../schemas";
import { BASE_RULES, describe, newId, saveAsset } from "../shared";
import { defineWorkflow } from "../types";

type Post = z.infer<typeof ContentPlanOutput>["posts"][number];

const Input = z.object({
  goal: z.string().trim().max(200).default("Get my first customers"),
  platforms: z.array(z.string().trim().max(40)).min(1, "Pick at least one platform.").max(6),
  postsPerWeek: z.number().int().min(1).max(7).default(3),
  canMake: z.array(z.string().trim().max(60)).max(8).default([]),
  details: z.string().trim().max(2000).default(""),
});

const DAYS: Post["day"][] = ["Monday", "Wednesday", "Friday", "Tuesday", "Thursday", "Saturday", "Sunday"];

/** Generic post recipes for when no AI provider is configured. They teach real structure, using only the saved profile. */
function templatePost(index: number, platform: string, b: ReturnType<typeof describe>, canMake: string[]): Post {
  const noFace = canMake.includes("No face on camera");
  const recipes: Omit<Post, "day" | "platform">[] = [
    {
      format: "Carousel",
      pillar: "Teach",
      idea: `Three mistakes ${b.audience} make, and what to do instead`,
      why_this_works: "Useful lists get saved and shared, and they show you understand the problem before you ask for anything.",
      pov: { perspective: "An expert friend talking directly to the reader", how_to_do_it: "Write every slide as if you're texting one person. Use \"you\", not \"customers\"." },
      hook: `[Number] mistakes ${b.audience} make (and how to avoid them)`,
      structure: [
        { label: "Slide 1", show: "Large text on a plain background", say: `[Number] mistakes ${b.audience} make` },
        { label: "Slide 2", show: "One mistake, in large text", say: "Mistake 1: [a mistake you've really seen]" },
        { label: "Slide 3", show: "One sentence with the fix", say: "Instead: [what to do]" },
        { label: "Slide 4", show: "Next mistake, same layout", say: "Mistake 2: [mistake]. Instead: [fix]" },
        { label: "Slide 5", show: "Your logo and one line", say: `Want help with this? ${b.name} does it for you.` },
      ],
      visuals: { image_direction: "No photos needed. Make it in a free design tool like Canva.", framing: "Square or 4:5, one idea per slide", style: "Two colors at most, and text large enough to read on a phone", avoid: "Paragraphs on slides and busy backgrounds" },
      writing: { caption: `Most ${b.audience} run into this. Which one have you done?\n\n[One sentence on why you care about this.]`, tone_notes: "Friendly and direct, like advice from someone who's been there." },
      call_to_action: "Ask a question in the caption, so people reply.",
      hashtags: [],
      time_needed: "About 45 minutes",
      checklist: ["Write down three real mistakes", "Write the fix for each one", "Design the slides using one template", "Paste the caption and publish"],
      how_to_measure: "Count saves and shares after 3 days.",
    },
    {
      format: "Short video",
      pillar: "Behind the scenes",
      idea: `A look at how ${b.name} is being built, or how your work gets done`,
      why_this_works: "People buy from people. Showing the real work builds trust before you have any reviews.",
      pov: noFace
        ? { perspective: "Over-the-shoulder, showing your hands or screen", how_to_do_it: "Prop your phone behind you, and film your hands or screen while you work. Add your voice afterward." }
        : { perspective: "You, talking to the camera", how_to_do_it: "Hold your phone at eye level, stand facing a window, and talk as if to one friend." },
      hook: `I'm building ${b.name}, and here's the part nobody tells you`,
      structure: [
        { label: "Shot 1 (0-3 sec)", show: noFace ? "Close-up of your hands starting work" : "Your face, close to the camera", say: "Say the hook" },
        { label: "Shot 2 (3-15 sec)", show: "The real work, as it happens", say: "One thing that surprised you or went wrong" },
        { label: "Shot 3 (15-25 sec)", show: "What you did about it", say: "What you learned" },
        { label: "Shot 4 (25-30 sec)", show: "Back to you, or the finished thing", say: `Follow along if you're ${b.audience}.` },
      ],
      visuals: { image_direction: "Film on your phone, in vertical format, near a window.", framing: "Vertical 9:16, with the subject in the middle", style: "Natural light and on-screen captions, since many people watch without sound", avoid: "Long intros, and saying your name before the hook" },
      writing: { caption: "Building this in public. [One line on what you're working on this week.]", tone_notes: "Honest and a little imperfect. Don't polish it." },
      call_to_action: "Invite people to follow along.",
      hashtags: [],
      time_needed: "About 30 minutes",
      checklist: ["Pick one thing you did this week", "Film 4 short clips", "Add captions in the app's editor", "Publish"],
      how_to_measure: "Check how many people watched past 3 seconds.",
    },
    {
      format: "Photo post",
      pillar: "Your story",
      idea: `Why you started ${b.name}`,
      why_this_works: "A real reason makes you memorable, and it attracts people with the same problem.",
      pov: { perspective: "First person, in your own words", how_to_do_it: "Start with the moment you noticed the problem, not with your company." },
      hook: "I started this because [the moment you got frustrated]",
      structure: [
        { label: "Paragraph 1", show: "A photo of you or your workspace", say: "The moment you noticed the problem" },
        { label: "Paragraph 2", show: "Same photo", say: `What it's like for ${b.audience}` },
        { label: "Paragraph 3", show: "Same photo", say: `What ${b.name} does about it, in one sentence` },
      ],
      visuals: { image_direction: "A real photo of you, or your desk or product. Use your phone.", framing: "Vertical, with space around you", style: "Natural light, no filters or stock photos", avoid: "Logos on their own and stock images" },
      writing: { caption: `I started ${b.name} because [your reason].\n\n[What you've learned so far.]\n\nIf this sounds like you, I'd love to hear from you.`, tone_notes: "Personal. Write the way you talk." },
      call_to_action: "Invite people to reply or message you.",
      hashtags: [],
      time_needed: "About 20 minutes",
      checklist: ["Write down the moment you noticed the problem", "Take one photo", "Write the caption", "Publish and reply to every comment"],
      how_to_measure: "Count comments and messages.",
    },
  ];
  return { ...recipes[index % recipes.length], day: DAYS[index % DAYS.length], platform };
}

export const contentPlan = defineWorkflow({
  id: "content_plan",
  label: "Content plan",
  module: "content",
  credits: 3,
  feature: "content_plan",
  effort: "high",
  maxTokens: 28000,
  scopes: ["profile", "brand", "knowledge", "goals", "audit", "marketing", "metrics", "documents"],
  stages: ["Learning about your audience", "Choosing what to post", "Writing each post, shot by shot", "Saving your plan"],
  input: Input,
  output: ContentPlanOutput,
  system: `${BASE_RULES}

Task: Tell this business exactly what to post this week and exactly how to make each post. The owner should be able to pick up their phone and follow it without any other advice.
- Each post must be specific to this business, audience and platform. Never give a generic idea like "share a tip". Say which tip.
- pov is whose eyes the viewer sees through, and how to physically do it.
- structure goes slide by slide, shot by shot or paragraph by paragraph, with exactly what to show and exactly what to say.
- visuals must be doable with what they said they can make. If they don't want to be on camera, never ask them to be.
- caption is complete and ready to paste. Use [placeholders] for anything you weren't told. Never invent customers, numbers or results.
- Respect each platform's conventions. Vertical video for TikTok, Reels and Shorts. Carousels and photos for Instagram. Text-first for X, Threads and LinkedIn.
- Use a mix of pillars, and don't sell in every post.
- checklist is the literal to-do list for that post.
- Create exactly the number of posts requested, spread across the week.`,
  prompt: (input) =>
    [
      `Goal right now: ${input.goal}`,
      `Platforms: ${input.platforms.join(", ")}`,
      `Posts this week: ${input.postsPerWeek}`,
      input.canMake.length ? `What they can make: ${input.canMake.join(", ")}` : null,
      input.details ? `Other details: ${input.details}` : null,
    ].filter(Boolean).join("\n"),
  fallback: (input, _e, { business }) => {
    const b = describe(business);
    return {
      title: `${input.postsPerWeek}-post starter plan (template)`,
      strategy: `This is a starter structure, not tailored advice. For ${b.audience}, it mixes teaching something useful, showing the real work, and telling your story, so people learn to trust you before you ask them to buy. Add an API key to get ideas written for your business.`,
      pillars: [
        { name: "Teach", why: "Being useful earns attention.", example: `Mistakes ${b.audience} make` },
        { name: "Behind the scenes", why: "Showing the work builds trust.", example: "What you did this week" },
        { name: "Your story", why: "A real reason makes you memorable.", example: `Why you started ${b.name}` },
      ],
      posts: Array.from({ length: input.postsPerWeek }, (_, i) => templatePost(i, input.platforms[i % input.platforms.length], b, input.canMake)),
      avoid: ["Only posting about what you sell", "Waiting until it's perfect", "Trying every platform at once"],
      assumptions: ["No AI provider is configured, so this is a template built from your profile."],
    };
  },
  persist: async (output, input, _e, env) => {
    const id = newId();
    await saveAsset(env.db, env, { id, module: "content", asset_type: "weekly_plan", title: output.title, content: output, inputs: input });
    return { id, href: `/app/content?asset=${id}`, notify: { title: "Your content plan is ready", body: `${output.posts.length} posts, ready to make.` } };
  },
});
