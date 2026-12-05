/**
 * A single shared password in front of the whole app.
 *
 * This is not user accounts and is not pretending to be: everyone who gets in shares one
 * exam bank and one review history (see the per-user state milestone in PROJECT_PLAN.md).
 * Its only job is keeping strangers off a deployment whose sign-in gate is disabled, so
 * one secret is the right size of solution.
 *
 * `APP_PASSWORD` unset means no gate at all, which keeps local development as it was.
 */

export const UNLOCK_COOKIE = "ep_unlock";

/** 30 days: long enough that a learner isn't retyping it, short enough to expire. */
export const UNLOCK_MAX_AGE = 60 * 60 * 24 * 30;

export function appPassword() {
  const value = process.env.APP_PASSWORD?.trim();
  return value ? value : null;
}

/**
 * The cookie value for a password: a SHA-256 of the password and a fixed label.
 *
 * The cookie never carries the password itself, and it can't be forged without knowing it.
 * Web Crypto rather than `node:crypto` so this behaves the same wherever the proxy runs.
 */
export async function unlockToken(password: string) {
  const data = new TextEncoder().encode(`english-practice-app:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Compares without leaking how much of the value matched. */
export function constantTimeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hasValidUnlockCookie(cookieValue: string | undefined) {
  const password = appPassword();
  if (!password) return true;
  if (!cookieValue) return false;
  return constantTimeEqual(cookieValue, await unlockToken(password));
}

/**
 * Where to send someone after unlocking. Only same-site paths are honoured, so the
 * `next` parameter can't be used to bounce a visitor off to another host.
 */
export function safeRedirectPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}
