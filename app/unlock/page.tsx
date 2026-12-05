import { Button, FeedbackBanner, Input } from "@/components/site-shell";

/**
 * The shared-password gate's only page.
 *
 * A plain server-rendered form posting to /api/unlock — no client component, no state, and
 * nothing that needs JavaScript, so the one page a locked-out visitor can reach is also the
 * one least able to fail.
 */
export default async function UnlockPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;

  return (
    <main className="mx-auto max-w-md space-y-6">
      <div className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-ice-400">Private</p>
        <h1 className="text-3xl font-bold tracking-tight text-white">English Practice</h1>
        <p className="text-sm text-gunmetal-300">
          This practice bank is private. Enter the password to continue.
        </p>
      </div>

      {error ? (
        <FeedbackBanner
          tone="error"
          title="That password didn't work"
          message="Check it and try again."
        />
      ) : null}

      <form action="/api/unlock" method="post" className="space-y-4">
        <input type="hidden" name="next" value={next ?? "/"} />
        <Input
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          autoFocus
          required
        />
        <Button type="submit">Continue</Button>
      </form>

      <p className="text-xs text-gunmetal-500">
        One password covers everyone using this deployment, and everyone shares the same
        review history.
      </p>
    </main>
  );
}
