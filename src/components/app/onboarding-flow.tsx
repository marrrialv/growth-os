"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/logo";
import { Sprout } from "@/components/sprout";
import { completeOnboarding } from "@/lib/actions/workspace";
import { BUSINESS_MODELS, CHALLENGES, MODEL_QUESTIONS, STAGES, type BusinessModel, type Stage } from "@/lib/domain";
import { cn } from "@/lib/utils";
import { ErrorNote, Field } from "./primitives";

type Path = "beginner" | "experienced";

const SCREENS: Record<Path, { id: string; label: string }[]> = {
  beginner: [{ id: "start", label: "Start" }, { id: "business", label: "Your idea" }, { id: "what", label: "Who it's for" }],
  experienced: [
    { id: "start", label: "Start" },
    { id: "business", label: "Your business" },
    { id: "what", label: "What you do" },
    { id: "where", label: "Where you are" },
    { id: "details", label: "Details" },
  ],
};

export function OnboardingFlow({ initialPath }: { initialPath?: Path }) {
  const [path, setPath] = useState<Path>(initialPath ?? "experienced");
  const [step, setStep] = useState(initialPath ? 1 : 0);
  const [direction, setDirection] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    name: "",
    website_url: "",
    business_model: "" as BusinessModel | "",
    description: "",
    products: "",
    target_audience: "",
    main_goal: "",
    stage: "early" as Stage,
    challenges: [] as string[],
    performance_notes: "",
    model_answers: {} as Record<string, string>,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const questions = useMemo(() => (form.business_model ? MODEL_QUESTIONS[form.business_model] : []), [form.business_model]);

  const beginner = path === "beginner";
  const STEPS = SCREENS[path];
  const screen = STEPS[step].id;
  const canContinue = screen === "business" ? form.name.trim() && form.business_model : true;

  const choosePath = (next: Path) => {
    setPath(next);
    setDirection(1);
    setStep(1);
  };

  const go = (delta: number) => {
    setError(null);
    setDirection(delta);
    setStep((s) => s + delta);
  };

  const finish = () =>
    start(async () => {
      setError(null);
      // On success the action redirects to the welcome screen.
      const result = await completeOnboarding({
        ...form,
        marketing_experience: path,
        stage: beginner ? "idea" : form.stage,
        main_goal: form.main_goal || (beginner ? "Get my first customers" : ""),
      });
      if (result && !result.ok) setError(result.error);
    });

  return (
    <Frame>
      <div className="mx-auto w-full max-w-xl">
        <ol className="mb-8 flex gap-1.5" aria-label="Progress">
          {STEPS.map(({ label }, i) => (
            <li key={label} className="flex-1">
              <span className="bg-secondary block h-1 overflow-hidden rounded-full">
                <motion.span className="bg-primary block h-full rounded-full" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} />
              </span>
              <span className={cn("mt-1.5 hidden text-[0.6875rem] sm:block", i === step ? "text-foreground" : "text-muted-foreground")}>{label}</span>
            </li>
          ))}
        </ol>

        <div className="relative min-h-[26rem]">
          <AnimatePresence mode="wait" custom={direction} initial={false}>
            <motion.div
              key={step}
              custom={direction}
              initial={{ opacity: 0, x: direction * 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -20 }}
              transition={{ duration: 0.22 }}
              className="space-y-5"
            >
              {screen === "start" && (
                <>
                  <Sprout size={64} mood="happy" className="float-slow" />
                  <Heading title="Where are you right now?" body="There's no wrong answer. This decides how we talk to you and what we show you first." />
                  <div className="space-y-2.5">
                    <button type="button" onClick={() => choosePath("beginner")} className="border-primary bg-forest-soft hover:shadow-[0_8px_36px_-8px_rgb(184,242,78,0.5)] block w-full rounded-2xl border p-5 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99]">
                      <span className="font-display block text-xl font-semibold tracking-tight">I&apos;m just launching, and I have no idea where to start</span>
                      <span className="text-muted-foreground mt-1 block text-sm leading-relaxed">You have a business, app or idea, but marketing feels like a foreign language. We&apos;ll tell you exactly what to do, one step at a time, in plain English.</span>
                    </button>
                    <button type="button" onClick={() => choosePath("experienced")} className="bg-card hover:border-input block w-full rounded-2xl border p-5 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99]">
                      <span className="font-display block text-xl font-semibold tracking-tight">I already have a business running</span>
                      <span className="text-muted-foreground mt-1 block text-sm leading-relaxed">You have some customers or marketing, and want to find out what to improve.</span>
                    </button>
                  </div>
                </>
              )}
              {screen === "business" && (
                <>
                  <Heading
                    title={beginner ? "First, what are you launching?" : "Tell us about your business"}
                    body={beginner ? "Just the basics. It's fine if things aren't figured out yet." : "Advice changes a lot by business type, so this shapes everything that follows."}
                  />
                  <Field label={beginner ? "What's it called?" : "Business name"} htmlFor="name" hint={beginner ? "A working name is fine." : undefined}>
                    <Input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} autoFocus />
                  </Field>
                  <Field label="Website" htmlFor="website" hint={beginner ? "Don't have one yet? Leave this empty. That's completely fine." : "Optional. Needed if you want a website audit."}>
                    <Input id="website" placeholder="yourbusiness.com" value={form.website_url} onChange={(e) => set("website_url", e.target.value)} />
                  </Field>
                  <fieldset>
                    <legend className="text-[0.8125rem] font-medium">{beginner ? "Which is closest?" : "Business model"}</legend>
                    <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                      {BUSINESS_MODELS.map((m) => (
                        <button
                          type="button"
                          key={m.id}
                          aria-pressed={form.business_model === m.id}
                          onClick={() => set("business_model", m.id)}
                          className={cn(
                            "rounded-lg border px-3 py-2 text-left transition-all duration-150 active:scale-[0.99]",
                            form.business_model === m.id ? "border-primary bg-forest-soft" : "bg-card hover:border-input",
                          )}
                        >
                          <span className="block text-[0.8125rem] font-medium">{m.label}</span>
                          <span className="text-muted-foreground block text-xs">{m.hint}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}
              {screen === "what" && (
                <>
                  <Heading title={beginner ? "Tell us about it, in your own words" : "What do you do, and for whom?"} body={beginner ? "No marketing words needed. Write it like you'd explain it to a friend. A guess is fine." : "A sentence or two each is plenty. You can skip anything and add it later."} />
                  <Field label={beginner ? "What does it do?" : "What does the business do?"} htmlFor="desc">
                    <Textarea id="desc" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} />
                  </Field>
                  <Field label={beginner ? "What will people pay for?" : "Products or services"} htmlFor="products">
                    <Textarea id="products" rows={2} value={form.products} onChange={(e) => set("products", e.target.value)} />
                  </Field>
                  <Field label={beginner ? "Who do you think it's for?" : "Target audience"} htmlFor="audience">
                    <Input id="audience" placeholder={beginner ? "e.g. Busy parents, or small shop owners" : "Who buys from you?"} value={form.target_audience} onChange={(e) => set("target_audience", e.target.value)} />
                  </Field>
                </>
              )}
              {screen === "where" && (
                <>
                  <Heading title="Where are you now?" body="This helps Growth OS focus on what matters at your stage." />
                  <Field label="Main goal" htmlFor="goal">
                    <Input id="goal" placeholder="e.g. Reach 200 paying customers this year" value={form.main_goal} onChange={(e) => set("main_goal", e.target.value)} />
                  </Field>
                  <fieldset>
                    <legend className="text-[0.8125rem] font-medium">Stage</legend>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {STAGES.map((s) => (
                        <button
                          type="button"
                          key={s.id}
                          aria-pressed={form.stage === s.id}
                          onClick={() => set("stage", s.id)}
                          className={cn("rounded-lg border px-2.5 py-2 text-left transition-all duration-150", form.stage === s.id ? "border-primary bg-forest-soft" : "bg-card hover:border-input")}
                        >
                          <span className="block text-[0.8125rem] font-medium">{s.label}</span>
                          <span className="text-muted-foreground block text-[0.6875rem] leading-tight">{s.hint}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset>
                    <legend className="text-[0.8125rem] font-medium">Main challenges</legend>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {CHALLENGES.map((c) => {
                        const on = form.challenges.includes(c);
                        return (
                          <button
                            type="button"
                            key={c}
                            aria-pressed={on}
                            onClick={() => set("challenges", on ? form.challenges.filter((x) => x !== c) : [...form.challenges, c])}
                            className={cn("inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[0.8125rem] transition-colors", on ? "border-primary bg-forest-soft" : "bg-card hover:border-input")}
                          >
                            {on && <Check className="size-3" />}
                            {c}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                </>
              )}
              {screen === "details" && (
                <>
                  <Heading title="A few specifics" body="All optional. Answers you give here are treated as facts you reported, not as verified data." />
                  {questions.map((q) => (
                    <Field key={q.key} label={q.label} htmlFor={q.key}>
                      <Input
                        id={q.key}
                        placeholder={q.placeholder}
                        value={form.model_answers[q.key] ?? ""}
                        onChange={(e) => set("model_answers", { ...form.model_answers, [q.key]: e.target.value })}
                      />
                    </Field>
                  ))}
                  <Field label="Revenue or performance, if you'd like to share" htmlFor="perf">
                    <Input id="perf" placeholder="e.g. About $12k a month, flat since spring" value={form.performance_notes} onChange={(e) => set("performance_notes", e.target.value)} />
                  </Field>
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {error && <div className="mt-4"><ErrorNote message={error} /></div>}

        <div className="mt-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => go(-1)} disabled={step === 0} className={cn(step === 0 && "invisible")}>
            <ArrowLeft /> Back
          </Button>
          <div className="flex items-center gap-2">
            {step > 1 && step < STEPS.length - 1 && <Button variant="ghost" onClick={() => go(1)}>Skip</Button>}
            {step === 0 ? null : step < STEPS.length - 1 ? (
              <Button onClick={() => go(1)} disabled={!canContinue}>Continue <ArrowRight /></Button>
            ) : (
              <Button onClick={finish} disabled={pending}>{pending ? "Creating…" : beginner ? "Show me where to start" : "Create workspace"} <ArrowRight /></Button>
            )}
          </div>
        </div>
      </div>
    </Frame>
  );
}

function Heading({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h1 className="display text-[2.25rem]">{title}</h1>
      <p className="text-muted-foreground mt-2 text-sm leading-relaxed">{body}</p>
    </div>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col px-5 py-6 md:px-10">
      <Logo />
      <main className="flex flex-1 items-center py-8">{children}</main>
    </div>
  );
}
