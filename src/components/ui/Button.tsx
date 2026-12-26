import type { ButtonHTMLAttributes } from "react";

const VARIANTS = {
  primary:
    "border-emerald-400 bg-emerald-500 font-bold text-slate-950 hover:bg-emerald-400 disabled:border-slate-700 disabled:bg-slate-800 disabled:text-slate-500",
  secondary:
    "border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-500 hover:bg-slate-700 disabled:opacity-50",
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS;
}

export function Button({ variant = "secondary", className = "", ...props }: Props) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
