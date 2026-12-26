import { AlertTriangle, CheckCircle2, Siren } from "lucide-react";

export type Severity = "fine" | "intermediate" | "danger";

// The user's explicit triage color rule: RED danger, YELLOW intermediate, GREEN all fine —
// always paired with an icon and text label so meaning never rides on color alone.
const STYLES: Record<Severity, { label: string; pill: string; icon: typeof Siren }> = {
  danger: {
    label: "CRITICAL DANGER",
    pill: "bg-red-100 text-red-800 border-red-300",
    icon: Siren,
  },
  intermediate: {
    label: "INTERMEDIATE WARNING",
    pill: "bg-amber-100 text-amber-900 border-amber-300",
    icon: AlertTriangle,
  },
  fine: {
    label: "FINE — NORMAL",
    pill: "bg-emerald-100 text-emerald-800 border-emerald-300",
    icon: CheckCircle2,
  },
};

export function SeverityBadge({ severity, testid }: { severity: string; testid?: string }) {
  const s = STYLES[(severity as Severity) in STYLES ? (severity as Severity) : "fine"];
  const Icon = s.icon;
  return (
    <span
      data-testid={testid}
      aria-live={severity === "danger" ? "assertive" : "polite"}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${s.pill}`}
    >
      <Icon className={`h-3.5 w-3.5 shrink-0 ${severity === "danger" ? "animate-alert-pulse" : ""}`} aria-hidden />
      {s.label}
    </span>
  );
}

// 4px left-accent bar color per triage status.
export const severityAccent: Record<string, string> = {
  danger: "border-l-red-600",
  intermediate: "border-l-amber-500",
  fine: "border-l-emerald-500",
};

export const severityText: Record<string, string> = {
  danger: "text-red-700",
  intermediate: "text-amber-700",
  fine: "text-emerald-700",
};

// Device identities (design system): DripSense sky, OxygenSense teal, BPSense violet.
export const deviceIdentity: Record<string, { name: string; classes: string; hex: string }> = {
  dripsense: { name: "DripSense IV", classes: "bg-sky-50 text-sky-700 border-sky-200", hex: "#0284C7" },
  oxygensense: { name: "OxygenSense", classes: "bg-teal-50 text-teal-700 border-teal-200", hex: "#0D9488" },
  bpsense: { name: "BPSense", classes: "bg-violet-50 text-violet-700 border-violet-200", hex: "#7C3AED" },
};

export function formatMetric(type: string, m: Record<string, number>): string {
  if (type === "dripsense") return `${Math.round(m.flowRate ?? 0)} mL/hr`;
  if (type === "oxygensense") return `${Math.round(m.spo2 ?? 0)}% SpO₂`;
  if (type === "bpsense") return `${Math.round(m.systolic ?? 0)}/${Math.round(m.diastolic ?? 0)} mmHg`;
  return "—";
}
