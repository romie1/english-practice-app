import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { appPassword, hasValidUnlockCookie, UNLOCK_COOKIE } from "@/lib/app-password";

// const PUBLIC_PATHS = ["/login", "/auth"]; // unused while the login gate below is disabled

// The gate's own pages, which must stay reachable while locked.
const UNLOCK_PATHS = ["/unlock", "/api/unlock"];

export async function proxy(request: NextRequest) {
  // The shared-password gate (lib/app-password.ts) runs before anything else, so a locked
  // deployment does no database work for a visitor who isn't getting in. It is inert unless
  // APP_PASSWORD is set, which is why local development is unaffected.
  if (appPassword() && !UNLOCK_PATHS.some((path) => request.nextUrl.pathname.startsWith(path))) {
    const unlocked = await hasValidUnlockCookie(request.cookies.get(UNLOCK_COOKIE)?.value);
    if (!unlocked) {
      const url = request.nextUrl.clone();
      url.pathname = "/unlock";
      url.search = "";
      // Where to land once unlocked, so a shared deep link still works.
      url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
      return NextResponse.redirect(url);
    }
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    }
  );

  // getClaims() verifies the JWT locally instead of trusting the cookie as-is.
  await supabase.auth.getClaims();

  // TEMPORARY: magic-link sign-in isn't working end-to-end yet (Supabase keeps reporting
  // the link as expired/invalid even on a fresh click — still unresolved). The login gate
  // is disabled for now so the app is usable; lib/current-user.ts falls back to a fixed
  // local profile to match. Re-enable this redirect once login is fixed.
  // const isPublicPath = PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));
  // if (!data?.claims && !isPublicPath) {
  //   const url = request.nextUrl.clone();
  //   url.pathname = "/login";
  //   return NextResponse.redirect(url);
  // }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
