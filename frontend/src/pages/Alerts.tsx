import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertRow } from "@/components/AlertRow";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiGet } from "@/lib/api";
import type { Alert } from "@/lib/types";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "active" | "acknowledged";
type SeverityFilter = "" | "danger" | "intermediate";

const SEVERITY_FILTERS: { value: SeverityFilter; label: string; dot: string }[] = [
  { value: "danger", label: "Danger", dot: "bg-red-500" },
  { value: "intermediate", label: "Intermediate", dot: "bg-amber-400" },
  { value: "", label: "All severities", dot: "bg-emerald-500" },
];

export default function Alerts() {
  const [status, setStatus] = useState<StatusFilter>("all");
  const [severity, setSeverity] = useState<SeverityFilter>("");

  const qs = new URLSearchParams();
  if (status !== "all") qs.set("status", status);
  if (severity) qs.set("severity", severity);
  qs.set("limit", "100");

  const alertsQ = useQuery({
    queryKey: ["alerts", status, severity],
    queryFn: () => apiGet<Alert[]>(`/alerts?${qs.toString()}`),
    refetchInterval: 3000,
  });
  const alerts = alertsQ.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">Clinical triage feed</h1>
        <p className="text-sm text-slate-500">
          Color-coded alert history — red for danger, yellow for intermediate, green when all is fine
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={status} onValueChange={(v: string) => setStatus(v as StatusFilter)}>
          <TabsList>
            <TabsTrigger value="all" data-testid="alerts-filter-all">All</TabsTrigger>
            <TabsTrigger value="active" data-testid="alerts-filter-active">Active</TabsTrigger>
            <TabsTrigger value="acknowledged" data-testid="alerts-filter-acknowledged">Acknowledged</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="flex items-center gap-1.5">
          {SEVERITY_FILTERS.map((f) => (
            <Button
              key={f.label}
              size="sm"
              variant={severity === f.value ? "default" : "outline"}
              data-testid={`alerts-severity-${f.value || "any"}-filter`}
              onClick={() => setSeverity(f.value)}
            >
              <span className={cn("mr-1.5 h-2 w-2 rounded-full", f.dot)} aria-hidden />
              {f.label}
            </Button>
          ))}
        </div>
      </div>

      {alertsQ.isLoading ? (
        <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ) : alertsQ.isError ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500" data-testid="alerts-page-error">
          Alert feed unavailable — reconnecting…
        </p>
      ) : alerts.length === 0 ? (
        <div className="rounded-lg border border-emerald-200 bg-[#F0FDF4] p-4 text-sm font-medium text-emerald-800" data-testid="alerts-empty">
          Nothing here — no alerts match this filter.
        </div>
      ) : (
        <div className="space-y-2" data-testid="alerts-list">
          {alerts.map((a) => (
            <AlertRow key={a.id} alert={a} />
          ))}
        </div>
      )}
    </div>
  );
}
