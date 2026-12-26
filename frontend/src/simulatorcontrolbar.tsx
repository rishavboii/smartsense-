import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiGet, apiPost } from "@/lib/api";
import type { PatientCard, SimulatorStatus } from "@/lib/types";

// Interactive demo toolbar: pause/resume the live feed and inject clinical scenarios
// (danger SpO2 drop, BP elevation warning, or reset the ward to normal rhythm).
export function SimulatorControlBar({ patients }: { patients: PatientCard[] }) {
  const qc = useQueryClient();
  const [patientId, setPatientId] = useState("");
  const active = patientId || patients[0]?.id || "";

  const { data: sim } = useQuery({
    queryKey: ["simulator"],
    queryFn: () => apiGet<SimulatorStatus>("/simulator"),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["patients"] });
    void qc.invalidateQueries({ queryKey: ["alerts"] });
  };

  const toggle = useMutation({
    mutationFn: (enabled: boolean) => apiPost<SimulatorStatus>("/simulator/toggle", { enabled }),
    onSuccess: (s) => {
      toast.success(s.enabled ? "Live simulator resumed" : "Live simulator paused");
      void qc.invalidateQueries({ queryKey: ["simulator"] });
    },
    onError: () => toast.error("Could not change the simulator"),
  });

  const scenario = useMutation({
    mutationFn: (v: { patient_id: string; scenario: string }) => apiPost("/simulator/scenario", v),
    onSuccess: () => {
      toast.success("Scenario applied — feed updates every few seconds");
      invalidate();
    },
    onError: () => toast.error("Could not apply the scenario"),
  });

  const run = (scn: string) => {
    if (!active) {
      toast.error("Add a patient first");
      return;
    }
    scenario.mutate({ patient_id: active, scenario: scn });
  };

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5"
      data-testid="simulator-control-bar"
    >
      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Demo simulator {sim ? (sim.enabled ? "· live" : "· paused") : ""}
      </span>
      <Button
        size="sm"
        variant={sim?.enabled ? "outline" : "default"}
        data-testid="simulator-toggle-btn"
        onClick={() => toggle.mutate(!sim?.enabled)}
      >
        {sim?.enabled ? "Pause feed" : "Resume feed"}
      </Button>
      <Select value={active} onValueChange={(v: string) => setPatientId(v)}>
        <SelectTrigger size="sm" className="w-[200px]" data-testid="simulator-patient-select">
          <SelectValue placeholder="Select patient">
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
      <Button
        size="sm"
        variant="destructive"
        data-testid="simulator-inject-danger-btn"
        onClick={() => run("hypoxia")}
      >
        Inject danger (SpO₂ drop)
      </Button>
      <Button
        size="sm"
        variant="default"
        className="bg-amber-600 text-white hover:bg-amber-700"
        data-testid="simulator-inject-warning-btn"
        onClick={() => run("bp_spike")}
      >
        Inject warning (BP spike)
      </Button>
      <Button size="sm" variant="outline" data-testid="simulator-reset-btn" onClick={() => run("normal")}>
        Reset to normal
      </Button>
    </div>
  );
}
