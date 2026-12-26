import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, formatDistanceToNow } from "date-fns";
import { ArrowLeft, Download } from "lucide-react";
import { toast } from "sonner";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "@/lib/recharts";
import { AlertRow } from "@/components/AlertRow";
import { SeverityBadge, deviceIdentity, formatMetric, severityAccent, severityText } from "@/components/SeverityBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiDownload, apiGet } from "@/lib/api";
import type { DeviceType, PatientDetail as PatientDetailData, Reading } from "@/lib/types";
import { cn } from "@/lib/utils";

const DEVICE_TYPES: DeviceType[] = ["dripsense", "oxygensense", "bpsense"];

const CHARTS: Record<DeviceType, { lines: { key: string; label: string; stroke: string }[] }> = {
  dripsense: {
    lines: [
      { key: "flowRate", label: "Flow (mL/hr)", stroke: "#0284C7" },
      { key: "volumeRemaining", label: "Bag remaining (%)", stroke: "#D97706" },
    ],
  },
  oxygensense: {
    lines: [
      { key: "spo2", label: "SpO₂ (%)", stroke: "#0D9488" },
      { key: "pulseRate", label: "Pulse (bpm)", stroke: "#64748B" },
    ],
  },
  bpsense: {
    lines: [
      { key: "systolic", label: "Systolic", stroke: "#7C3AED" },
      { key: "diastolic", label: "Diastolic", stroke: "#A78BFA" },
    ],
  },
};

function seriesFor(readings: Reading[], type: DeviceType): Array<Record<string, string | number>> {
  return readings
    .filter((r) => r.device_type === type)
    .slice(0, 60)
    .reverse()
    .map((r) => ({
      t: format(new Date(r.recorded_at), "HH:mm:ss"),
      ...r.metrics,
    }));
}

function TrendChart({ type, readings }: { type: DeviceType; readings: Reading[] }) {
  const identity = deviceIdentity[type];
  const data = seriesFor(readings, type);
  return (
    <Card size="sm" data-testid={`chart-${type}`}>
      <CardHeader>
        <CardTitle className="text-sm" style={{ color: identity?.hex }}>
          {identity?.name} trend
        </CardTitle>
        <CardDescription className="text-xs">Last {data.length} readings · archived for audit</CardDescription>
      </CardHeader>
      <CardContent className="h-48">
        {data.length === 0 ? (
          <p className="flex h-full items-center justify-center text-xs text-slate-400">No readings yet</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="t" tick={{ fontSize: 10, fill: "#64748B" }} interval="preserveStartEnd" minTickGap={40} />
              <YAxis tick={{ fontSize: 10, fill: "#64748B" }} width={48} />
              <Tooltip labelFormatter={(label: string) => `Time ${label}`} />
              {CHARTS[type].lines.map((l) => (
                <Line key={l.key} type="monotone" dataKey={l.key} name={l.label} stroke={l.stroke} strokeWidth={2} dot={false} isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}

export default function PatientDetail() {
  const { id } = useParams<{ id: string }>();
  const [exporting, setExporting] = useState(false);
  const detailQ = useQuery({
    queryKey: ["patient", id],
    queryFn: () => apiGet<PatientDetailData>(`/patients/${id}`),
    refetchInterval: 3000,
    enabled: !!id,
  });

  if (detailQ.isLoading) {
    return <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />;
  }

  const data = detailQ.data;
  if (!data) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-6 text-sm text-slate-500" data-testid="patient-detail-error">
        {detailQ.isError ? "Patient chart unavailable — reconnecting…" : "Patient not found."}
      </div>
    );
  }

  const p = data.patient;

  const onExport = async () => {
    if (!id) return;
    setExporting(true);
    try {
      await apiDownload(
        `/patients/${id}/export`,
        `smartsense-${p.name.toLowerCase().replace(/\s+/g, "-")}-audit.csv`,
      );
      toast.success("CSV audit export downloaded");
    } catch {
      toast.error("Could not download the export");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Link to="/patients" className="inline-flex items-center gap-1 text-sm font-medium text-sky-700 hover:text-sky-800" data-testid="back-to-patients-link">
        <ArrowLeft className="h-4 w-4" aria-hidden /> All patients
      </Link>

      <Card size="sm" className={cn("border-l-4", severityAccent[p.worst_severity])} data-testid="patient-detail-header">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="border-slate-200 bg-slate-100 font-mono text-xs font-semibold tracking-wider text-slate-700" data-testid={`patient-bed-badge-${p.id}`}>
                  BED {p.bed}
                </Badge>
                <SeverityBadge severity={p.worst_severity} testid={`patient-triage-status-${p.id}`} />
              </div>
              <CardTitle className="text-xl">{p.name}</CardTitle>
              <CardDescription>
                {p.diagnosis ?? "Under observation"}
                {p.age ? ` · ${p.age}y` : ""}
                {p.sex ? ` · ${p.sex}` : ""}
                {p.attending_doctor_name ? ` · Attending: ${p.attending_doctor_name}` : ""}
              </CardDescription>
            </div>
            <Button variant="outline" onClick={onExport} disabled={exporting} data-testid="export-csv-btn">
              <Download className="mr-1.5 h-4 w-4" aria-hidden />
              {exporting ? "Exporting…" : "Export CSV audit"}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {DEVICE_TYPES.map((t) => {
              const r = p.latest_readings[t];
              return (
                <div key={t} className="rounded-md border border-slate-100 bg-slate-50/70 px-3 py-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: deviceIdentity[t]?.hex }}>
                    {deviceIdentity[t]?.name}
                  </p>
                  <p data-testid={`vital-${t}-value-${p.id}`} className={cn("font-mono text-xl font-bold tracking-tighter", severityText[r?.severity ?? "fine"])}>
                    {r ? formatMetric(t, r.metrics) : "—"}
                  </p>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {DEVICE_TYPES.map((t) => (
          <TrendChart key={t} type={t} readings={data.readings} />
        ))}
      </div>

      <section className="space-y-2">
        <h2 className="font-heading text-lg font-bold tracking-tight text-slate-900">Alert history</h2>
        {data.alerts.length === 0 ? (
          <div className="rounded-lg border border-emerald-200 bg-[#F0FDF4] p-4 text-sm font-medium text-emerald-800" data-testid="no-patient-alerts">
            No alerts recorded for this patient.
          </div>
        ) : (
          <div className="space-y-2" data-testid="patient-alert-history">
            {data.alerts.map((a) => (
              <AlertRow key={a.id} alert={a} />
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-heading text-lg font-bold tracking-tight text-slate-900">Archived readings</h2>
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-testid="archived-readings-table">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead>Recorded</TableHead>
                <TableHead>Device</TableHead>
                <TableHead>Metrics</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Source</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.readings.slice(0, 20).map((r) => (
                <TableRow key={r.id} data-testid={`reading-row-${r.id}`}>
                  <TableCell className="font-mono text-xs">
                    {format(new Date(r.recorded_at), "HH:mm:ss")}
                    <span className="ml-1 text-slate-400">
                      ({formatDistanceToNow(new Date(r.recorded_at), { addSuffix: true })})
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={cn("font-mono text-[10px]", deviceIdentity[r.device_type]?.classes)}>
                      {deviceIdentity[r.device_type]?.name ?? r.device_type}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs text-slate-600">
                    {Object.entries(r.metrics)
                      .map(([k, v]) => `${k} ${Math.round(v)}`)
                      .join(" · ")}
                  </TableCell>
                  <TableCell>
                    <SeverityBadge severity={r.severity} testid={`reading-severity-${r.id}`} />
                  </TableCell>
                  <TableCell className="text-xs capitalize text-slate-500">{r.source}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
