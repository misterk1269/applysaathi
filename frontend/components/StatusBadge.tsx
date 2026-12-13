import { AlertTriangle, CheckCircle2, CircleAlert, Clock } from "lucide-react";

type BadgeVariant = "green" | "yellow" | "red" | "neutral" | "blue";

const STYLES: Record<BadgeVariant, string> = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-800",
  yellow: "border-amber-200 bg-amber-50 text-amber-800",
  red: "border-rose-200 bg-rose-50 text-rose-800",
  blue: "border-blue-200 bg-blue-50 text-blue-800",
  neutral: "border-line bg-slate-50 text-slate-700",
};

export function StatusBadge({
  variant,
  label,
}: {
  variant: BadgeVariant;
  label: string;
}) {
  const Icon =
    variant === "green"
      ? CheckCircle2
      : variant === "yellow"
        ? AlertTriangle
        : variant === "red"
          ? CircleAlert
          : Clock;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STYLES[variant]}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>{label}</span>
    </span>
  );
}
