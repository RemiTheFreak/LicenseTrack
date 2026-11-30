import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-brand-fg shadow-card hover:bg-brand-hover",
  secondary:
    "border border-line-strong bg-surface text-ink shadow-card hover:bg-brand-soft",
  ghost: "text-ink-muted hover:bg-brand-soft hover:text-ink",
  danger:
    "border border-status-expired/30 bg-status-expired-soft text-status-expired hover:border-status-expired/60",
};

const sizes: Record<Size, string> = {
  sm: "px-3 py-1.5 text-[0.8125rem]",
  md: "px-4 py-2.5 text-sm",
};

/** Class string for anything that should look like a button (links too). */
export function buttonClass({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: Variant;
  size?: Size;
  className?: string;
} = {}) {
  return `${base} ${variants[variant]} ${sizes[size]} ${className}`.trim();
}

export function Button({
  variant,
  size,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
}) {
  return (
    <button
      type={type}
      className={buttonClass({ variant, size, className })}
      {...props}
    />
  );
}
