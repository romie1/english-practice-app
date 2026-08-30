import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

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
      <p className="text-sm font-medium uppercase tracking-[0.2em] text-ice-400">{eyebrow}</p>
      <h1 className="text-4xl font-bold tracking-tight text-white sm:text-5xl">{title}</h1>
      <p className="max-w-2xl text-base text-gunmetal-300 sm:text-lg">{description}</p>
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
    <div className="rounded-2xl border border-gunmetal-800 bg-gunmetal-900/70 p-5 shadow-lg shadow-gunmetal-950/20">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {description ? <p className="mt-2 text-sm text-gunmetal-300">{description}</p> : null}
      {children ? <div className="mt-4">{children}</div> : null}
    </div>
  );
}

export function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs uppercase tracking-[0.15em] text-gunmetal-400">
        <span>{label}</span>
        <span>{Math.round(value)}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-gunmetal-800">
        <div className="h-full rounded-full bg-gradient-to-r from-ice-500 to-ice-200" style={{ width: `${value}%` }} />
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
  // Mint and flare rather than the ice accent: Correct and Incorrect have to stay
  // distinguishable from each other and from ordinary interactive elements.
  const toneStyles = {
    success: "border-mint-400/40 bg-mint-400/10 text-mint-200",
    error: "border-flare-400/40 bg-flare-400/10 text-flare-200",
    neutral: "border-gunmetal-700 bg-gunmetal-800 text-gunmetal-100",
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
  primary: "bg-ice-400 text-gunmetal-950 hover:bg-ice-300",
  accent: "bg-mint-400 text-gunmetal-950 hover:bg-mint-300",
  outline: "border border-gunmetal-700 text-white hover:border-gunmetal-500 hover:bg-gunmetal-800",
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
  "w-full rounded-xl border border-gunmetal-700 bg-gunmetal-950/80 p-3 text-sm text-white outline-none placeholder:text-gunmetal-500 disabled:opacity-60";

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
      {label ? <span className="block text-xs uppercase tracking-[0.2em] text-gunmetal-400">{label}</span> : null}
      {multiline ? (
        <textarea className={classes} {...(props as ComponentPropsWithoutRef<"textarea">)} />
      ) : (
        <input className={classes} {...(props as ComponentPropsWithoutRef<"input">)} />
      )}
    </label>
  );
}
