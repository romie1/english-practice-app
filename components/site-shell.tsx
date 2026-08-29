import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

const navItems = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/exercises", label: "Exercises" },
  { href: "/add", label: "Add Content" },
];

export function SiteHeader() {
  return (
    <header className="border-b border-slate-800 bg-slate-950/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-0 sm:px-6 lg:px-8">
        <Link href="/" className="text-lg font-semibold tracking-tight text-white">
          English Practice
        </Link>
        <nav className="-mx-1 flex items-center gap-1 overflow-x-auto text-sm text-slate-300 sm:mx-0 sm:gap-2">
          {navItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-full px-3 py-2 transition hover:bg-slate-800 hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function PageHero({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-8 space-y-4">
      <p className="text-sm font-medium uppercase tracking-[0.2em] text-emerald-400">{eyebrow}</p>
      <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">{title}</h1>
      <p className="max-w-2xl text-base text-slate-300 sm:text-lg">{description}</p>
    </div>
  );
}

export function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 shadow-lg shadow-slate-950/20">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {description ? <p className="mt-2 text-sm text-slate-300">{description}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.15em] text-slate-400">
        <span>{label}</span>
        <span>{Math.round(value)}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

export function FeedbackBanner({
  tone,
  title,
  message,
}: {
  tone: "success" | "error" | "neutral";
  title: string;
  message: string;
}) {
  const toneStyles = {
    success: "border-emerald-500/40 bg-emerald-500/10 text-emerald-100",
    error: "border-rose-500/40 bg-rose-500/10 text-rose-100",
    neutral: "border-slate-700 bg-slate-800 text-slate-100",
  };

  return (
    <div className={`rounded-xl border p-4 ${toneStyles[tone]}`}>
      <p className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-sm text-current/90">{message}</p>
    </div>
  );
}

type ButtonVariant = "primary" | "accent" | "outline";

const buttonBaseStyles =
  "inline-flex items-center justify-center rounded-full px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";

const buttonVariantStyles: Record<ButtonVariant, string> = {
  primary: "bg-emerald-500 text-slate-950 hover:bg-emerald-400",
  accent: "bg-cyan-500 text-slate-950 hover:bg-cyan-400",
  outline: "border border-slate-700 text-white hover:border-slate-500 hover:bg-slate-800",
};

type ButtonAsLink = { variant?: ButtonVariant; className?: string; href: string } & Omit<
  ComponentPropsWithoutRef<typeof Link>,
  "href" | "className"
>;
type ButtonAsButton = { variant?: ButtonVariant; className?: string; href?: undefined } & Omit<
  ComponentPropsWithoutRef<"button">,
  "className"
>;

export function Button({ variant = "primary", className, ...props }: ButtonAsLink | ButtonAsButton) {
  const classes = `${buttonBaseStyles} ${buttonVariantStyles[variant]} ${className ?? ""}`.trim();

  if (props.href) {
    const { href, ...linkProps } = props as ButtonAsLink;
    return <Link href={href} className={classes} {...linkProps} />;
  }

  const buttonProps = props as ButtonAsButton;
  return <button className={classes} {...buttonProps} />;
}

const inputStyles =
  "w-full rounded-xl border border-slate-700 bg-slate-950/80 p-3 text-sm text-white outline-none placeholder:text-slate-500 disabled:opacity-60";

type InputAsTextarea = { label?: string; multiline: true; className?: string } & Omit<
  ComponentPropsWithoutRef<"textarea">,
  "className"
>;
type InputAsInput = { label?: string; multiline?: false; className?: string } & Omit<
  ComponentPropsWithoutRef<"input">,
  "className"
>;

export function Input({ label, multiline, className, ...props }: InputAsTextarea | InputAsInput) {
  const classes = `${inputStyles} ${multiline ? "min-h-28" : ""} ${className ?? ""}`.trim();

  return (
    <label className="block space-y-2">
      {label ? <span className="block text-xs uppercase tracking-[0.2em] text-slate-400">{label}</span> : null}
      {multiline ? (
        <textarea className={classes} {...(props as ComponentPropsWithoutRef<"textarea">)} />
      ) : (
        <input className={classes} {...(props as ComponentPropsWithoutRef<"input">)} />
      )}
    </label>
  );
}
