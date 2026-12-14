import { NextResponse } from "next/server";
import {
  appPassword,
  constantTimeEqual,
  safeRedirectPath,
  unlockToken,
  UNLOCK_COOKIE,
  UNLOCK_MAX_AGE,
} from "@/lib/app-password";

/**
 * Checks the shared password and, if it matches, sets the unlock cookie.
 *
 * Takes a form post rather than JSON so /unlock can stay a plain server-rendered form.
 * The password is never echoed back and never reaches a URL — only the redirect target and
 * a generic error flag do.
 */
export async function POST(request: Request) {
  const password = appPassword();
  const form = await request.formData().catch(() => null);
  const submitted = String(form?.get("password") ?? "");
  const next = safeRedirectPath(form?.get("next")?.toString());

  // With no password configured there is nothing to unlock; don't hand out a cookie.
  if (!password) {
    return NextResponse.redirect(new URL(next, request.url));
  }

  if (!constantTimeEqual(submitted, password)) {
    const url = new URL("/unlock", request.url);
    url.searchParams.set("next", next);
    url.searchParams.set("error", "1");
    return NextResponse.redirect(url);
  }

  const response = NextResponse.redirect(new URL(next, request.url));
  response.cookies.set({
    name: UNLOCK_COOKIE,
    value: await unlockToken(password),
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: UNLOCK_MAX_AGE,
  });
  return response;
}
