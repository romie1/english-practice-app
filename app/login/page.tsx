"use client";

import { useState, type FormEvent } from "react";
import { Button, FeedbackBanner, Input } from "@/components/site-shell";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "sending" | "sent" | "error";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<State>("idle");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setState("sending");

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/confirm`,
      },
    });

    setState(error ? "error" : "sent");
  }

  return (
    <main className="mx-auto max-w-md space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-emerald-400">Sign in</p>
        <h1 className="text-3xl font-bold tracking-tight text-white">English Practice</h1>
        <p className="text-sm text-slate-300">
          Enter your email and we&apos;ll send you a magic link — no password needed.
        </p>
      </div>

      {state === "sent" ? (
        <FeedbackBanner
          tone="success"
          title="Check your inbox"
          message={`We sent a sign-in link to ${email}. Open it on this device to continue.`}
        />
      ) : (
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input
            type="email"
            required
            placeholder="you@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Button type="submit" disabled={!email.trim() || state === "sending"}>
            {state === "sending" ? "Sending..." : "Send magic link"}
          </Button>
          {state === "error" ? (
            <FeedbackBanner tone="error" title="Couldn't send the link" message="Something went wrong — try again." />
          ) : null}
        </form>
      )}
    </main>
  );
}
