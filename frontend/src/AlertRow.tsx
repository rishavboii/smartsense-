import { formatDistanceToNow } from "date-fns";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Mail, MailX } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SeverityBadge, deviceIdentity, severityAccent } from "@/components/SeverityBadge";
import { apiPost } from "@/lib/api";
import type { Alert } from "@/lib/types";
import { cn } from "@/lib/utils";

// One triage row: color-coded severity (red/yellow/green rule), live message, email audit
// badge, and an acknowledge action — shared by the ward ticker and the Alerts page.
export function AlertRow({ alert }: { alert: Alert }) {
  const qc = useQueryClient();
  const ack = useMutation({
    mutationFn: () => apiPost<Alert>(`/alerts/${alert.id}/acknowledge`),
    onSuccess: () => {
      toast.success(`Alert acknowledged by ${alert.patient_name}'s care team`);
      void qc.invalidateQueries({ queryKey: ["alerts"] });
      void qc.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: () => toast.error("Could not acknowledge the alert"),
  });
  const device = deviceIdentity[alert.device_type];

  return (
    <div
      data-testid={`alert-item-${alert.id}`}
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-l-4 border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between",
        severityAccent[alert.severity] ?? severityAccent.fine,
      )}
    >
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <SeverityBadge severity={alert.severity} testid={`alert-severity-${alert.id}`} />
          {device && (
            <Badge variant="outline" className={device.classes}>
              {device.name}
            </Badge>
          )}
          <span className="text-xs font-medium text-slate-500">
            {alert.patient_name} · {formatDistanceToNow(new Date(alert.created_at), { addSuffix: true })}
          </span>
        </div>
        <p className="text-sm font-medium text-slate-800">
          {alert.message}
          <span className="ml-2 font-mono text-xs text-slate-500">{alert.value}</span>
        </p>
        {alert.status === "acknowledged" && (
          <p className="text-xs font-medium text-emerald-700" data-testid={`alert-acked-by-${alert.id}`}>
            Acknowledged by {alert.acknowledged_by_name ?? "staff"}
            {alert.acknowledged_at
              ? ` · ${formatDistanceToNow(new Date(alert.acknowledged_at), { addSuffix: true })}`
              : ""}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {alert.email_sent ? (
          <Badge
            variant="outline"
            className="border-sky-200 bg-sky-50 text-sky-700"
            title={`Email dispatched to the attending doctor and ${alert.email_recipients.length - 1} nurse(s)`}
            data-testid={`alert-email-badge-${alert.id}`}
          >
            <Mail className="mr-1 h-3.5 w-3.5" aria-hidden />
            Email dispatched
          </Badge>
        ) : (
          <Badge variant="outline" className="border-slate-200 bg-slate-50 text-slate-400" title="No RED email sent for this alert">
            <MailX className="mr-1 h-3.5 w-3.5" aria-hidden />
            No email
          </Badge>
        )}
        {alert.status === "active" && (
          <Button
            size="sm"
            variant="outline"
            className="border-sky-600 text-sky-700 hover:bg-sky-50 hover:text-sky-800"
            data-testid={`alert-acknowledge-btn-${alert.id}`}
            disabled={ack.isPending}
            onClick={() => ack.mutate()}
          >
            {ack.isPending ? "Acknowledging…" : "Acknowledge"}
          </Button>
        )}
      </div>
    </div>
  );
}
