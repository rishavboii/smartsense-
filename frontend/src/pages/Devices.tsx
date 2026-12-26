import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Plus } from "lucide-react";
import { toast } from "sonner";
import { deviceIdentity } from "@/components/SeverityBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import type { Device, DeviceType, PatientCard } from "@/lib/types";
import { useMe } from "@/lib/useMe";
import { cn } from "@/lib/utils";

function DeviceDialog({
  open,
  onOpenChange,
  device,
  patients,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  device: Device | null;
  patients: PatientCard[];
}) {
  const qc = useQueryClient();
  const [type, setType] = useState<DeviceType>("dripsense");
  const [label, setLabel] = useState("");
  const [patientId, setPatientId] = useState("");
  const [status, setStatus] = useState("online");

  useEffect(() => {
    if (open) {
      setType((device?.type as DeviceType) ?? "dripsense");
      setLabel(device?.label ?? "");
      setPatientId(device?.patient_id ?? "");
      setStatus(device?.status ?? "online");
    }
  }, [open, device]);

  const save = useMutation({
    mutationFn: () =>
      device
        ? apiPatch<Device>(`/devices/${device.id}`, {
            label,
            patient_id: patientId || null,
            status,
          })
        : apiPost<Device>("/devices", { type, label, patient_id: patientId || null }),
    onSuccess: () => {
      toast.success(device ? "Device updated" : "Device registered");
      onOpenChange(false);
      void qc.invalidateQueries({ queryKey: ["devices"] });
      void qc.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: () => toast.error("Could not save the device"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="device-dialog">
        <DialogHeader>
          <DialogTitle>{device ? `Edit ${device.serial}` : "Register device"}</DialogTitle>
          <DialogDescription>Attach SmartSense hardware to a patient bed.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          {!device && (
            <div className="space-y-1.5">
              <Label>Device type</Label>
              <Select value={type} onValueChange={(v: string) => setType(v as DeviceType)}>
                <SelectTrigger data-testid="device-type-select">
                  <SelectValue>{(v: string) => deviceIdentity[v]?.name ?? v}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(deviceIdentity) as DeviceType[]).map((t) => (
                    <SelectItem key={t} value={t}>
                      {deviceIdentity[t].name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="device-label">Label</Label>
            <Input id="device-label" value={label} onChange={(e) => setLabel(e.target.value)} required data-testid="device-label-input" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Attached patient</Label>
              <Select value={patientId} onValueChange={(v: string) => setPatientId(v)}>
                <SelectTrigger data-testid="device-patient-select">
                  <SelectValue placeholder="Unattached">
                    {(v: string) => {
                      const p = patients.find((x) => x.id === v);
                      return p ? `${p.name} · Bed ${p.bed}` : "";
                    }}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {patients.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} · Bed {p.bed}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {device && (
              <div className="space-y-1.5">
                <Label>Status</Label>
                <Select value={status} onValueChange={(v: string) => setStatus(v)}>
                  <SelectTrigger data-testid="device-status-select">
                    <SelectValue>{(v: string) => v}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="online">online</SelectItem>
                    <SelectItem value="offline">offline</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={save.isPending} data-testid="device-form-submit">
              {save.isPending ? "Saving…" : device ? "Save changes" : "Register device"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Devices() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Device | null>(null);
  const [revealed, setRevealed] = useState<Record<string, string>>({});

  const devicesQ = useQuery({ queryKey: ["devices"], queryFn: () => apiGet<Device[]>("/devices"), refetchInterval: 5000 });
  const patientsQ = useQuery({ queryKey: ["patients"], queryFn: () => apiGet<PatientCard[]>("/patients"), refetchInterval: 5000 });
  const patients = patientsQ.data ?? [];
  const devices = devicesQ.data ?? [];
  const canEdit = me?.role === "admin" || me?.role === "doctor";

  const patientName = (pid: string | null) => {
    const p = patients.find((x) => x.id === pid);
    return p ? `${p.name} · Bed ${p.bed}` : "Unattached";
  };

  const remove = useMutation({
    mutationFn: (id: string) => apiDelete(`/devices/${id}`),
    onSuccess: () => {
      toast.success("Device removed from the registry");
      void qc.invalidateQueries({ queryKey: ["devices"] });
      void qc.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: () => toast.error("Could not remove the device"),
  });

  const revealKey = async (id: string) => {
    try {
      const res = await apiGet<{ pairing_key: string }>(`/devices/${id}/pairing-key`);
      setRevealed((r) => ({ ...r, [id]: res.pairing_key }));
    } catch {
      toast.error("Could not read the pairing key");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">Devices</h1>
          <p className="text-sm text-slate-500">Connected DripSense, OxygenSense and BPSense fleet</p>
        </div>
        {canEdit && (
          <Button
            data-testid="device-add-btn"
            onClick={() => {
              setEditing(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" aria-hidden />
            Register device
          </Button>
        )}
      </div>

      {devicesQ.isLoading ? (
        <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ) : devicesQ.isError ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500" data-testid="devices-error">
          Device registry unavailable — reconnecting…
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-testid="devices-table">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead>Device</TableHead>
                <TableHead>Attached patient</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Battery</TableHead>
                <TableHead>Pairing key</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {devices.map((d) => (
                <TableRow key={d.id} data-testid={`device-row-${d.id}`}>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={cn("font-mono text-[10px]", deviceIdentity[d.type]?.classes)}>
                        {deviceIdentity[d.type]?.name ?? d.type}
                      </Badge>
                      <div>
                        <p className="font-medium text-slate-900">{d.label}</p>
                        <p className="font-mono text-xs text-slate-500">{d.serial}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-slate-600" data-testid={`device-patient-${d.id}`}>
                    {patientName(d.patient_id)}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                        d.status === "online"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-slate-50 text-slate-500"
                      }`}
                      data-testid={`device-status-${d.id}`}
                    >
                      <span className={cn("h-1.5 w-1.5 rounded-full", d.status === "online" ? "bg-emerald-500" : "bg-slate-400")} aria-hidden />
                      {d.status}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-sm" data-testid={`device-battery-${d.id}`}>
                    {Math.round(d.battery)}%
                  </TableCell>
                  <TableCell>
                    {revealed[d.id] ? (
                      <span className="font-mono text-xs text-slate-600" data-testid={`device-key-${d.id}`}>
                        {revealed[d.id]}
                      </span>
                    ) : (
                      canEdit && (
                        <Button size="sm" variant="ghost" onClick={() => void revealKey(d.id)} data-testid={`device-reveal-key-${d.id}`}>
                          <KeyRound className="mr-1 h-3.5 w-3.5" aria-hidden />
                          Show
                        </Button>
                      )
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="ghost"
                          data-testid={`device-edit-btn-${d.id}`}
                          onClick={() => {
                            setEditing(d);
                            setDialogOpen(true);
                          }}
                        >
                          Edit
                        </Button>
                      )}
                      {me?.role === "admin" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-700 hover:bg-red-50 hover:text-red-800"
                          data-testid={`device-delete-btn-${d.id}`}
                          disabled={remove.isPending}
                          onClick={() => remove.mutate(d.id)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {devices.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-slate-500" data-testid="devices-empty">
                    No devices registered yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <DeviceDialog open={dialogOpen} onOpenChange={setDialogOpen} device={editing} patients={patients} />
    </div>
  );
}
