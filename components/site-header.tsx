import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/exercises", label: "Exercises" },
  { href: "/add", label: "Add Content" },
  { href: "/import", label: "Import" },
];

export async function SiteHeader() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims);

  return (
    <header className="border-b border-gunmetal-800 bg-gunmetal-950/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-0 sm:px-6 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight text-white">
          English Practice
        </Link>
        <nav className="-mx-1 flex items-center gap-1 overflow-x-auto text-sm text-gunmetal-300 sm:mx-0 sm:gap-2">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full px-3 py-2 transition hover:bg-gunmetal-800 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
          {isSignedIn ? (
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="shrink-0 rounded-full px-3 py-2 transition hover:bg-gunmetal-800 hover:text-white"
              >
                Sign out
              </button>
            </form>
          ) : null}
        </nav>
      </div>
    </header>
  );
}
