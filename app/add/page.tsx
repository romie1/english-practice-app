"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, FeedbackBanner, Input, PageHero } from "@/components/site-shell";

type SubmitState = "idle" | "saving" | "saved" | "error";

function SentenceForm() {
  const [mandarinText, setMandarinText] = useState("");
  const [translation, setTranslation] = useState("");
  const [state, setState] = useState<SubmitState>("idle");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState("saving");

    try {
      const response = await fetch("/api/sentences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mandarinText, translation }),
      });
      if (!response.ok) throw new Error("Request failed");
      setMandarinText("");
      setTranslation("");
      setState("saved");
    } catch {
      setState("error");
    }
  }

  return (
    <Card title="Add a sentence" description="Store one lesson sentence and its accepted English meaning.">
      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <Input
          multiline
          placeholder="Mandarin sentence..."
          value={mandarinText}
          onChange={(event) => setMandarinText(event.target.value)}
        />
        <Input
          multiline
          placeholder="Accepted English translation..."
          value={translation}
          onChange={(event) => setTranslation(event.target.value)}
        />
        <Button variant="primary" type="submit" disabled={!mandarinText.trim() || !translation.trim() || state === "saving"}>
          Save sentence
        </Button>
        {state === "saved" ? (
          <FeedbackBanner tone="success" title="Saved" message="The sentence was added to the weekly stack." />
        ) : null}
        {state === "error" ? (
          <FeedbackBanner tone="error" title="Couldn't save" message="Something went wrong — try again." />
        ) : null}
      </form>
    </Card>
  );
}

function VocabForm() {
  const [word, setWord] = useState("");
  const [translation, setTranslation] = useState("");
  const [example, setExample] = useState("");
  const [state, setState] = useState<SubmitState>("idle");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState("saving");

    try {
      const response = await fetch("/api/vocabulary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word, translation, example }),
      });
      if (!response.ok) throw new Error("Request failed");
      setWord("");
      setTranslation("");
      setExample("");
      setState("saved");
    } catch {
      setState("error");
    }
  }

  return (
    <Card title="Add a vocabulary word" description="Save the word, translation, and optional example sentence.">
      <form className="mt-4 space-y-4" onSubmit={handleSubmit}>
        <Input placeholder="English word..." value={word} onChange={(event) => setWord(event.target.value)} />
        <Input
          placeholder="Translation..."
          value={translation}
          onChange={(event) => setTranslation(event.target.value)}
        />
        <Input
          multiline
          placeholder="Example sentence (optional)..."
          value={example}
          onChange={(event) => setExample(event.target.value)}
        />
        <Button variant="accent" type="submit" disabled={!word.trim() || !translation.trim() || state === "saving"}>
          Save word
        </Button>
        {state === "saved" ? (
          <FeedbackBanner tone="success" title="Saved" message="The word was added to the weekly stack." />
        ) : null}
        {state === "error" ? (
          <FeedbackBanner tone="error" title="Couldn't save" message="Something went wrong — try again." />
        ) : null}
      </form>
    </Card>
  );
}

export default function AddContentPage() {
  return (
    <main>
      <PageHero
        eyebrow="Add content"
        title="Capture fresh study material right after class."
        description="Log a Mandarin sentence with the accepted English meaning or a new vocab word with translation and example context."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <SentenceForm />
        <VocabForm />
      </div>
    </main>
  );
}
