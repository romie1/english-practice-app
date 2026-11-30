"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, FeedbackBanner, Input, PageHero } from "@/components/site-shell";

type SubmitState = "idle" | "saving" | "saved" | "error";
type FieldError = { field: string; message: string };

const TYPES = ["Production", "Recognition", "Choice"] as const;
const SKILLS = ["Vocabulary", "Phrase", "Pattern", "Grammar", "Synonym", "Confusable"] as const;

const EMPTY = {
  id: "",
  targetId: "",
  targetLabel: "",
  skill: "Vocabulary",
  type: "Production" as (typeof TYPES)[number],
  prompt: "",
  answer: "",
  acceptedAnswers: "",
  choiceA: "",
  choiceB: "",
  choiceC: "",
  choiceD: "",
  correctOption: "A",
  hint: "",
  explanation: "",
  noteTitle: "",
  noteUrl: "",
  dateAdded: "",
};

const selectStyles =
  "w-full rounded-xl border border-gunmetal-700 bg-gunmetal-950/80 p-3 text-sm text-white outline-none";

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly string[];
}) {
  return (
    <label className="block space-y-2">
      <span className="block text-xs uppercase tracking-[0.2em] text-gunmetal-400">{label}</span>
      <select className={selectStyles} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function AddContentPage() {
  const [form, setForm] = useState(EMPTY);
  const [state, setState] = useState<SubmitState>("idle");
  const [errors, setErrors] = useState<FieldError[]>([]);

  const isChoice = form.type === "Choice";

  function set<K extends keyof typeof EMPTY>(key: K, value: (typeof EMPTY)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (state !== "idle") setState("idle");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState("saving");
    setErrors([]);

    try {
      const response = await fetch("/api/questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({ errors: [] }));
        setErrors(data.errors ?? []);
        setState("error");
        return;
      }

      // Keep Target ID, Target and Skill — adding several variations of one Target in a row
      // is the common case, and retyping them each time is the main friction here.
      setForm((prev) => ({
        ...EMPTY,
        targetId: prev.targetId,
        targetLabel: prev.targetLabel,
        skill: prev.skill,
        type: prev.type,
      }));
      setState("saved");
    } catch {
      setErrors([{ field: "", message: "Couldn't reach the server." }]);
      setState("error");
    }
  }

  return (
    <main>
      <PageHero
        eyebrow="Add content"
        title="Add one question by hand."
        description="A manual escape hatch alongside the CSV and spreadsheet import — same validation rules, same ID-based rules. Bulk content belongs in the exam bank."
      />

      <form className="grid gap-6 lg:grid-cols-2" onSubmit={handleSubmit}>
        <Card title="Identity" description="IDs are stable — editing content later never changes them.">
          <div className="mt-4 space-y-4">
            <Input
              label="Question ID"
              placeholder="EX-GR-COND-009"
              value={form.id}
              onChange={(e) => set("id", e.target.value)}
            />
            <Input
              label="Target ID"
              placeholder="GR-COND-WISH-001"
              value={form.targetId}
              onChange={(e) => set("targetId", e.target.value)}
            />
            <Input
              label="Target"
              placeholder="have the potential to + V"
              value={form.targetLabel}
              onChange={(e) => set("targetLabel", e.target.value)}
            />
            <Select
              label="Skill"
              value={form.skill}
              onChange={(value) => set("skill", value)}
              options={SKILLS}
            />
            <Input
              label="Date added (optional)"
              type="date"
              value={form.dateAdded}
              onChange={(e) => set("dateAdded", e.target.value)}
            />
          </div>
        </Card>

        <Card title="Question" description="Choice questions need options and a correct answer; the others take a hint.">
          <div className="mt-4 space-y-4">
            <Select
              label="Type"
              value={form.type}
              onChange={(value) => set("type", value as (typeof TYPES)[number])}
              options={TYPES}
            />
            <Input
              label="Prompt"
              multiline
              placeholder={isChoice ? "She was ______ to hear the news." : "藝術有潛力促進人與人之間的連結。"}
              value={form.prompt}
              onChange={(e) => set("prompt", e.target.value)}
            />
            <Input
              label="Answer"
              multiline
              placeholder="Art has the potential to bring people together."
              value={form.answer}
              onChange={(e) => set("answer", e.target.value)}
            />

            {isChoice ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Choice A" value={form.choiceA} onChange={(e) => set("choiceA", e.target.value)} />
                  <Input label="Choice B" value={form.choiceB} onChange={(e) => set("choiceB", e.target.value)} />
                  <Input label="Choice C" value={form.choiceC} onChange={(e) => set("choiceC", e.target.value)} />
                  <Input label="Choice D" value={form.choiceD} onChange={(e) => set("choiceD", e.target.value)} />
                </div>
                <Select
                  label="Correct option"
                  value={form.correctOption}
                  onChange={(value) => set("correctOption", value)}
                  options={["A", "B", "C", "D"]}
                />
              </>
            ) : (
              <>
                <Input
                  label="Accepted answers (optional)"
                  multiline
                  placeholder="Separate alternatives with  ||  — e.g. Art can connect people || Art connects people"
                  value={form.acceptedAnswers}
                  onChange={(e) => set("acceptedAnswers", e.target.value)}
                />
                <Input
                  label="Hint (optional)"
                  placeholder="Art _____ bring people together."
                  value={form.hint}
                  onChange={(e) => set("hint", e.target.value)}
                />
              </>
            )}

            <Input
              label="Explanation (optional)"
              multiline
              value={form.explanation}
              onChange={(e) => set("explanation", e.target.value)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Note title (optional)"
                value={form.noteTitle}
                onChange={(e) => set("noteTitle", e.target.value)}
              />
              <Input
                label="Note URL (optional)"
                type="url"
                placeholder="https://notion.so/..."
                value={form.noteUrl}
                onChange={(e) => set("noteUrl", e.target.value)}
              />
            </div>
          </div>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          <Button type="submit" disabled={state === "saving"}>
            {state === "saving" ? "Saving..." : "Save question"}
          </Button>

          {state === "saved" ? (
            <FeedbackBanner
              tone="success"
              title="Question saved"
              message="Target details kept so you can add the next variation straight away."
            />
          ) : null}

          {state === "error" ? (
            <FeedbackBanner
              tone="error"
              title="Couldn't save this question"
              message={
                errors.length > 0
                  ? errors.map((e) => (e.field ? `${e.field}: ${e.message}` : e.message)).join("  ")
                  : "Something went wrong — try again."
              }
            />
          ) : null}
        </div>
      </form>
    </main>
  );
}
