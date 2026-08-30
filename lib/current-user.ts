import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

// Single-profile app (see PROJECT_PLAN.md "Profile Model") — there's exactly one real user,
// so the first authenticated request lazily provisions the matching Prisma User row.
//
// TEMPORARY: the login gate in proxy.ts is disabled because magic-link sign-in isn't
// working end-to-end yet, so there's no session to read claims from. Falls back to a fixed
// local profile so the app stays usable. Once login is fixed, remove FALLBACK_USER_ID and
// go back to returning null when there's no session.
const FALLBACK_USER_ID = "00000000-0000-0000-0000-000000000001";
const FALLBACK_EMAIL = "local@englishpractice.app";

export async function requireCurrentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims) {
    return prisma.user.upsert({
      where: { id: FALLBACK_USER_ID },
      update: {},
      create: { id: FALLBACK_USER_ID, email: FALLBACK_EMAIL },
    });
  }

  const { sub: id, email } = data.claims;

  return prisma.user.upsert({
    where: { id },
    update: {},
    create: { id, email: email ?? "" },
  });
}
