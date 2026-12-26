import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { AlertRow } from "@/components/AlertRow";
import { SeverityBadge, deviceIdentity, formatMetric, severityAccent, severityText } from "@/components/SeverityBadge";
import { SimulatorControlBar } from "@/components/simulator/SimulatorControlBar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api";
import type { Alert, DeviceType, PatientCard, Reading } from "@/lib/types";
import { cn } from "@/lib/utils";

const DEVICE_TYPES: DeviceType[] = ["dripsense", "oxygensense", "bpsense"];

function VitalTile({ type, reading, patientId }: { type: DeviceType; reading?: Reading; patientId: string }) {
  const identity = deviceIdentity[type];
  return (
    <div className="rounded-md border border-slate-100 bg-slate-50/70 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: identity?.hex }}>
        {identity?.name}
      </p>
      <p
        data-testid={`vital-${type}-value-${patientId}`}
        className={cn("font-mono text-sm font-bold tracking-tight", severityText[reading?.severity ?? "fine"])}
      >
        {reading ? formatMetric(type, reading.metrics) : "—"}
      </p>
    </div>
  );
}

function PatientTile({ p }: { p: PatientCard }) {
  return (
    <Card
      size="sm"
      data-testid={`patient-card-${p.id}`}
      className={cn("border-l-4 shadow-xs transition-shadow hover:shadow-md", severityAccent[p.worst_severity])}
    >
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge
            variant="outline"
            className="border-slate-200 bg-slate-100 font-mono text-xs font-semibold tracking-wider text-slate-700"
            data-testid={`patient-bed-badge-${p.id}`}
          >
            BED {p.bed}
          </Badge>
          <SeverityBadge severity={p.worst_severity} testid={`patient-triage-status-${p.id}`} />
        </div>
        <CardTitle className="text-base">
          <Link
            to={`/patients/${p.id}`}
            className="hover:text-sky-700 focus-visible:outline-2 focus-visible:outline-sky-600"
            data-testid={`patient-name-link-${p.id}`}
          >
            {p.name}
          </Link>
        </CardTitle>
        <CardDescription className="text-xs">
          {p.diagnosis ?? "Under observation"}
          {p.age ? ` · ${p.age}y` : ""}
          {p.sex ? ` · ${p.sex}` : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          {DEVICE_TYPES.map((t) => (
            <VitalTile key={t} type={t} reading={p.latest_readings[t]} patientId={p.id} />
          ))}
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1">
            {p.devices.map((d) => (
              <Badge key={d.id} variant="outline" className={cn("font-mono text-[10px]", deviceIdentity[d.type]?.classes)}>
                {d.serial}
              </Badge>
            ))}
          </div>
          <Link
            to={`/patients/${p.id}`}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800"
            data-testid={`patient-open-${p.id}`}
          >
            Open chart <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function TriageBanner({ label, count, testid, classes }: { label: string; count: number; testid: string; classes: string }) {
  return (
    <div data-testid={testid} className={cn("rounded-lg border p-4", classes)}>
      <p className="text-[11px] font-semibold uppercase tracking-wider">{label}</p>
      <p className="font-mono text-3xl font-bold tracking-tighter">{count}</p>
    </div>
  );
}

export default function Home() {
  const patientsQ = useQuery({
    queryKey: ["patients"],
    queryFn: () => apiGet<PatientCard[]>("/patients"),
    refetchInterval: 3000,
  });
  const alertsQ = useQuery({
    queryKey: ["alerts", "active"],
    queryFn: () => apiGet<Alert[]>("/alerts?status=active&limit=20"),
    refetchInterval: 3000,
  });

  const patients = patientsQ.data ?? [];
  const alerts = alertsQ.data ?? [];
  const danger = patients.filter((p) => p.worst_severity === "danger").length;
  const intermediate = patients.filter((p) => p.worst_severity === "intermediate").length;
  const fine = patients.filter((p) => p.worst_severity === "fine").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">Ward Dashboard</h1>
          <p className="text-sm text-slate-500">
            Live telemetry from DripSense, OxygenSense and BPSense across the ward
          </p>
        </div>
        <span className="inline-flex items-center gap-2 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 sm:self-auto">
          <span className="h-2 w-2 animate-alert-pulse rounded-full bg-emerald-500" aria-hidden />
          Live · updates every 3s
        </span>
      </div>

      <SimulatorControlBar patients={patients} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-live="polite">
        <TriageBanner
          label="Danger — red"
          count={danger}
          testid="triage-danger-count"
          classes="border-red-200 bg-[#FEF2F2] text-red-700"
        />
        <TriageBanner
          label="Intermediate — yellow"
          count={intermediate}
          testid="triage-intermediate-count"
          classes="border-amber-200 bg-[#FFFBEB] text-amber-800"
        />
        <TriageBanner
          label="All fine — green"
          count={fine}
          testid="triage-fine-count"
          classes="border-emerald-200 bg-[#F0FDF4] text-emerald-800"
        />
      </div>

      <section className="space-y-2">
        <h2 className="font-heading text-lg font-bold tracking-tight text-slate-900">Live alert feed</h2>
        {alertsQ.isLoading ? (
          <div className="h-16 animate-pulse rounded-lg border border-slate-200 bg-white" />
        ) : alertsQ.isError ? (
          <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500" data-testid="alerts-feed-error">
            Live alert feed unavailable — reconnecting…
          </p>
        ) : alerts.length === 0 ? (
          <div className="rounded-lg border border-emerald-200 bg-[#F0FDF4] p-4 text-sm font-medium text-emerald-800" data-testid="no-active-alerts">
            All patients stable — no active alerts.
          </div>
        ) : (
          <div className="space-y-2">
            {alerts.slice(0, 5).map((a) => (
              <AlertRow key={a.id} alert={a} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-bold tracking-tight text-slate-900">Ward monitors</h2>
        {patientsQ.isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-52 animate-pulse rounded-lg border border-slate-200 bg-white" />
            ))}
          </div>
        ) : patientsQ.isError ? (
          <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500" data-testid="ward-feed-error">
            Ward feed unavailable — reconnecting…
          </p>
        ) : patients.length === 0 ? (
          <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500" data-testid="no-patients">
            <Plus className="h-4 w-4" aria-hidden />
            No patients on the ward yet — add one from the Patients page.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3" data-testid="ward-grid">
            {patients.map((p) => (
              <PatientTile key={p.id} p={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
