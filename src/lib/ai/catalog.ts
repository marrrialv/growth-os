/** Client-safe catalogs that define what each studio can produce. */

export const ASSET_TYPES = [
  { id: "social_posts", group: "Social & content", label: "Social media posts", instruction: "Write 5 distinct posts, each with a different angle." },
  { id: "content_ideas", group: "Social & content", label: "Content ideas", instruction: "Give 10 specific content ideas, each with a working title and the point it makes." },
  { id: "content_calendar", group: "Social & content", label: "Content calendar", instruction: "Create a 4-week calendar. One piece per planned post with date offset, channel, topic and angle." },
  { id: "video_script", group: "Social & content", label: "Video script", instruction: "Write a complete script with hook, body beats and call to action, plus on-screen notes." },
  { id: "video_hooks", group: "Social & content", label: "Short-form video hooks", instruction: "Write 10 hooks for the first 3 seconds of a short video, each with a different pattern." },
  { id: "ad_copy", group: "Advertising", label: "Advertising copy", instruction: "Write 3 ad concepts with headline, body and call to action." },
  { id: "google_ads", group: "Advertising", label: "Google Ads copy", instruction: "Write a responsive search ad set: 10 headlines (30 characters max) and 4 descriptions (90 characters max), plus suggested keywords themes." },
  { id: "meta_ads", group: "Advertising", label: "Meta Ads copy", instruction: "Write 3 Meta ad variations, each with primary text, headline and description." },
  { id: "email_campaign", group: "Email", label: "Email campaign", instruction: "Write one complete campaign email with 3 subject lines, preview text and body." },
  { id: "email_sequence", group: "Email", label: "Email sequence", instruction: "Write a 5-email sequence. Each piece gives send timing, subject, preview text and body." },
  { id: "newsletter", group: "Email", label: "Newsletter", instruction: "Write one complete newsletter issue with subject line and sections." },
  { id: "landing_headlines", group: "Website", label: "Landing-page headlines", instruction: "Write 10 headline and subhead pairs using different angles." },
  { id: "product_description", group: "Website", label: "Product descriptions", instruction: "Write a short and a long description for each main product or service." },
  { id: "promo_campaign", group: "Campaigns", label: "Promotional campaign", instruction: "Plan a promotion: concept, offer structure, timeline and the copy for each channel. Use placeholders for any offer you weren't told about." },
  { id: "marketing_strategy", group: "Campaigns", label: "Marketing strategy", instruction: "Write a focused marketing strategy: audience, message, channels and what to do first, each as a piece." },
  { id: "campaign_brief", group: "Campaigns", label: "Campaign brief", instruction: "Write a brief a freelancer could execute from: objective, audience, message, deliverables, constraints and measures." },
  { id: "product_launch", group: "Campaigns", label: "Product launch", instruction: "Plan a launch: before, during and after, with the copy for each channel. Use placeholders for dates and offers you were not told." },
  { id: "seasonal_campaign", group: "Campaigns", label: "Seasonal campaign", instruction: "Plan a seasonal campaign around the occasion in the details, with the copy for each channel." },
  { id: "ad_creative_brief", group: "Advertising", label: "Ad creative brief", instruction: "Write a brief a designer could execute: the concept, what to show, the copy, sizes and variations to test." },
  { id: "blog_post", group: "SEO & blog", label: "Blog post", instruction: "Write one complete, useful blog post with a title, meta description and sections. Never invent statistics or sources." },
  { id: "seo_plan", group: "SEO & blog", label: "SEO content plan", instruction: "Plan 10 articles, each with the search intent it answers, a working title and an outline. You have no keyword volume data, so never state search volumes." },
  { id: "repurpose", group: "Social & content", label: "Repurpose content", instruction: "Take the source content in the details and turn it into a post, a short video script, an email and a thread, each fitted to its format." },
  { id: "creative_concepts", group: "Campaigns", label: "Creative concepts", instruction: "Develop 4 distinct creative concepts, each with the idea, a sample headline and how it would look." },
] as const;

export const ASSET_GROUPS = ["Social & content", "Advertising", "Email", "SEO & blog", "Website", "Campaigns"] as const;

export const TONES = ["Clear and direct", "Warm and personal", "Confident and expert", "Playful", "Premium and restrained", "Bold and contrarian"];
export const PLATFORMS = ["Any", "LinkedIn", "Instagram", "X", "Threads", "TikTok", "YouTube", "Facebook", "Pinterest", "Snapchat", "Reddit", "Email", "Newsletter", "Substack", "Google", "Website", "WordPress", "Shopify"];

export type StudioMode = { id: string; label: string; hint: string; instruction: string };

export const PRICING_MODES: StudioMode[] = [
  { id: "review", label: "Review my pricing", hint: "Structure, positioning and weak spots", instruction: "Review the current pricing structure and positioning. Identify weaknesses." },
  { id: "tiers", label: "Develop tiers", hint: "A tier structure that fits your model", instruction: "Develop a tier structure with the logic behind each tier." },
  { id: "packaging", label: "Compare packaging", hint: "Options and their trade-offs", instruction: "Compare 3 distinct packaging strategies and explain the trade-offs." },
  { id: "upsell", label: "Upsells & cross-sells", hint: "More revenue from existing buyers", instruction: "Find upsell and cross-sell opportunities, with when to offer each." },
  { id: "monetization", label: "Improve monetization", hint: "New or better revenue streams", instruction: "Recommend ways to improve monetization for this business model." },
  { id: "page", label: "Pricing-page messaging", hint: "Copy for your pricing page", instruction: "Write pricing-page messaging: headline, tier descriptions, FAQ answers and objection handling." },
];

export const RETENTION_MODES: StudioMode[] = [
  { id: "analyze", label: "Analyze onboarding", hint: "Find friction in your flow", instruction: "Analyze the onboarding flow described and identify friction points, with improvements." },
  { id: "welcome", label: "Welcome emails", hint: "A strong first impression", instruction: "Write 3 welcome email options for a new customer." },
  { id: "sequence", label: "Onboarding sequence", hint: "A multi-step email series", instruction: "Write a complete onboarding email sequence of 5 to 7 emails tied to activation." },
  { id: "activation", label: "Improve activation", hint: "Get to first value faster", instruction: "Define the activation moment for this business and recommend how to get customers there faster." },
  { id: "campaigns", label: "Retention campaigns", hint: "Keep customers coming back", instruction: "Suggest retention and re-engagement campaigns, with triggers and messages." },
  { id: "churn", label: "Churn risks", hint: "Based on the data you provide", instruction: "Identify churn risks from the supplied data. If there is no data, say so and describe which signals to start tracking." },
];

export const CONVERSION_MODES: StudioMode[] = [
  { id: "analyze", label: "Analyze a page", hint: "Messaging and friction review", instruction: "Analyze this landing page's messaging and identify conversion friction." },
  { id: "headlines", label: "Better headlines", hint: "Headlines and subheads", instruction: "Write 8 stronger headlines and alternative messaging angles." },
  { id: "ctas", label: "Better CTAs", hint: "Calls to action that fit the moment", instruction: "Write better calls to action for this page and explain where each belongs." },
  { id: "copy", label: "Landing-page copy", hint: "Complete page copy", instruction: "Write complete landing-page copy, section by section, in page_structure." },
  { id: "value_prop", label: "Value proposition", hint: "Sharpen what you promise", instruction: "Write improved value propositions and explain the logic." },
  { id: "wireframe", label: "Page structure", hint: "A wireframe-style outline", instruction: "Design a wireframe-style page structure, section by section, with the job of each." },
  { id: "funnel", label: "Analyze my funnel", hint: "Where people drop off", instruction: "Analyze the funnel described, step by step. Use only numbers supplied. Say where the biggest drop appears to be, and what to measure if data is missing." },
  { id: "forms", label: "Improve a form", hint: "Fewer fields, more completions", instruction: "Review the form described or on this page, and recommend what to remove, reword or reorder." },
  { id: "offer", label: "Improve the offer", hint: "Make it easier to say yes", instruction: "Evaluate the offer: what is promised, how risk is handled, and urgency that is honest. Recommend improvements. Never invent fake scarcity." },
  { id: "pricing_page", label: "Pricing-page review", hint: "Clarity and objections", instruction: "Analyze this pricing page for clarity, anchoring, objections and calls to action." },
  { id: "checkout", label: "Checkout review", hint: "Where buyers hesitate", instruction: "Review the checkout described or on this page. Identify friction, missing reassurance and unnecessary steps." },
  { id: "ab_tests", label: "A/B test ideas", hint: "Experiments worth running", instruction: "Propose A/B tests, each with a falsifiable hypothesis and a metric." },
  { id: "trust", label: "Trust signals", hint: "What's missing and where it goes", instruction: "Recommend trust signals and where to place them. Never invent proof the business doesn't have." },
];
