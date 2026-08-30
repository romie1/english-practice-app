"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { EmailOtpType } from "@supabase/supabase-js";
import { Button, Card, FeedbackBanner } from "@/components/site-shell";
import { createClient } from "@/lib/supabase/client";

type State = "idle" | "confirming" | "error";

// Verifying automatically on GET (as a route handler) lets email-scanner prefetching
// (Gmail's link-safety checks, Outlook Safe Links, corporate antivirus) silently consume
// the single-use magic-link token before the real click — the usual cause of links that
// report "expired" on the first genuine click. Requiring an actual button press means
// scanners, which fetch the page but never run its JS or click anything, can't consume it.
function ConfirmForm() {
  const searchParams = useSearchParams();
  const [state, setState] = useState<State>("idle");

  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/";

  async function handleConfirm() {
    setState("confirming");
    const supabase = createClient();

    const { error } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : tokenHash && type
        ? await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
        : { error: new Error("missing confirmation params") };

    if (error) {
      setState("error");
    } else {
      window.location.assign(next);
    }
  }

  if (!code && !(tokenHash && type)) {
    return (
      <FeedbackBanner
        tone="error"
        title="Invalid link"
        message="This sign-in link is missing required information — request a new one from the login page."
      />
    );
  }

  return (
    <Card title="Confirm sign-in" description="Click below to finish signing in on this device.">
      <Button onClick={handleConfirm} disabled={state === "confirming"} className="mt-4">
        {state === "confirming" ? "Signing in..." : "Confirm sign-in"}
      </Button>
      {state === "error" ? (
        <div className="mt-4">
          <FeedbackBanner
            tone="error"
            title="Link expired"
            message="This link is invalid or has expired — request a new one from the login page."
          />
        </div>
      ) : null}
    </Card>
  );
}

export default function ConfirmPage() {
  return (
    <main className="mx-auto max-w-md space-y-6">
      <Suspense fallback={null}>
        <ConfirmForm />
      </Suspense>
    </main>
  );
}
