import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { SeverityBadge, deviceIdentity, severityAccent } from "@/components/SeverityBadge";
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
import { apiGet, apiPost } from "@/lib/api";
import type { DoctorOption, PatientCard } from "@/lib/types";
import { useMe } from "@/lib/useMe";
import { cn } from "@/lib/utils";

function AddPatientDialog() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [bed, setBed] = useState("");
  const [age, setAge] = useState("");
  const [sex, setSex] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [doctorId, setDoctorId] = useState("");

  const doctorsQ = useQuery({
    queryKey: ["doctors"],
    queryFn: () => apiGet<DoctorOption[]>("/doctors"),
    enabled: open,
  });

  const create = useMutation({
    mutationFn: () =>
      apiPost<PatientCard>("/patients", {
        name,
        bed,
        age: age ? Number(age) : null,
        sex: sex || null,
        diagnosis: diagnosis || null,
        attending_doctor_id: doctorId || null,
      }),
    onSuccess: () => {
      toast.success("Patient admitted");
      setOpen(false);
      setName("");
      setBed("");
      setAge("");
      setSex("");
      setDiagnosis("");
      setDoctorId("");
      void qc.invalidateQueries({ queryKey: ["patients"] });
    },
    onError: () => toast.error("Could not admit the patient"),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button data-testid="add-patient-btn" />}>
        <Plus className="mr-1.5 h-4 w-4" aria-hidden />
        Admit patient
      </DialogTrigger>
      <DialogContent data-testid="add-patient-dialog">
        <DialogHeader>
          <DialogTitle>Admit patient</DialogTitle>
          <DialogDescription>Register a new ward patient and attach monitoring.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="patient-name">Full name</Label>
              <Input id="patient-name" value={name} onChange={(e) => setName(e.target.value)} required data-testid="patient-name-input" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="patient-bed">Bed / room</Label>
              <Input id="patient-bed" value={bed} onChange={(e) => setBed(e.target.value)} required data-testid="patient-bed-input" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="patient-age">Age</Label>
              <Input id="patient-age" type="number" min={0} value={age} onChange={(e) => setAge(e.target.value)} data-testid="patient-age-input" />
            </div>
            <div className="space-y-1.5">
              <Label>Sex</Label>
              <Select value={sex} onValueChange={(v: string) => setSex(v)}>
                <SelectTrigger data-testid="patient-sex-select">
                  <SelectValue placeholder="Select">{(v: string) => (v ? v.toUpperCase() : "")}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="F">Female</SelectItem>
                  <SelectItem value="M">Male</SelectItem>
                  <SelectItem value="Other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Attending doctor</Label>
              <Select value={doctorId} onValueChange={(v: string) => setDoctorId(v)}>
                <SelectTrigger data-testid="patient-doctor-select">
                  <SelectValue placeholder="Unassigned">
                    {(v: string) => doctorsQ.data?.find((d) => d.user_id === v)?.name ?? ""}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(doctorsQ.data ?? []).map((d) => (
                    <SelectItem key={d.user_id} value={d.user_id}>
                      {d.name ?? d.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="patient-diagnosis">Working diagnosis</Label>
              <Input id="patient-diagnosis" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} data-testid="patient-diagnosis-input" />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending} data-testid="patient-form-submit">
              {create.isPending ? "Admitting…" : "Admit patient"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Patients() {
  const { data: me } = useMe();
  const patientsQ = useQuery({
    queryKey: ["patients"],
    queryFn: () => apiGet<PatientCard[]>("/patients"),
    refetchInterval: 3000,
  });
  const patients = patientsQ.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900">Patients</h1>
          <p className="text-sm text-slate-500">Ward roster with live triage status and connected devices</p>
        </div>
        {(me?.role === "admin" || me?.role === "doctor") && <AddPatientDialog />}
      </div>

      {patientsQ.isLoading ? (
        <div className="h-64 animate-pulse rounded-lg border border-slate-200 bg-white" />
      ) : patientsQ.isError ? (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500" data-testid="patients-error">
          Roster unavailable — reconnecting…
        </p>
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white" data-testid="patients-table">
          <Table>
            <TableHeader>
              <TableRow className="bg-slate-50">
                <TableHead>Patient</TableHead>
                <TableHead>Triage</TableHead>
                <TableHead>Diagnosis</TableHead>
                <TableHead>Devices</TableHead>
                <TableHead>Active alerts</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {patients.map((p) => (
                <TableRow key={p.id} data-testid={`patient-row-${p.id}`} className={cn("border-l-4", severityAccent[p.worst_severity])}>
                  <TableCell>
                    <Link to={`/patients/${p.id}`} className="font-medium text-slate-900 hover:text-sky-700" data-testid={`patient-row-name-${p.id}`}>
                      {p.name}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono" data-testid={`patient-row-bed-${p.id}`}>BED {p.bed}</span>
                      {p.age ? <span>· {p.age}y</span> : null}
                      {p.sex ? <span>· {p.sex}</span> : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <SeverityBadge severity={p.worst_severity} testid={`patient-triage-status-${p.id}`} />
                  </TableCell>
                  <TableCell className="max-w-64 text-sm text-slate-600">{p.diagnosis ?? "—"}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {p.devices.map((d) => (
                        <Badge key={d.id} variant="outline" className={cn("font-mono text-[10px]", deviceIdentity[d.type]?.classes)}>
                          {d.serial}
                        </Badge>
                      ))}
                      {p.devices.length === 0 && <span className="text-xs text-slate-400">None attached</span>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="font-mono font-bold" data-testid={`patient-alerts-count-${p.id}`}>
                      {p.active_alert_count}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Link to={`/patients/${p.id}`} className="text-xs font-semibold text-sky-700 hover:text-sky-800" data-testid={`patient-view-${p.id}`}>
                      Open chart
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
              {patients.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="py-10 text-center text-sm text-slate-500" data-testid="patients-empty">
                    No patients on the ward yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
