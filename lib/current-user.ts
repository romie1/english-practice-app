import { prisma } from "@/lib/prisma";
import { createClient } from "@/lib/supabase/server";

// Single-profile app (see PROJECT_PLAN.md "Profile Model") — there's exactly one real user,
// so the first authenticated request lazily provisions the matching Prisma User row.
export async function requireCurrentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();

  if (!data?.claims) {
    return null;
  }

  const { sub: id, email } = data.claims;

  return prisma.user.upsert({
    where: { id },
    update: {},
    create: { id, email: email ?? "" },
  });
}
