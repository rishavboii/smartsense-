// Hand-written mirrors of the Pydantic models in backend/models/schemas.py — nothing
// infers across the HTTP boundary, so keep every interface in sync with its model.
export type Severity = "fine" | "intermediate" | "danger";
export type Role = "admin" | "doctor" | "nurse";
export type DeviceType = "dripsense" | "oxygensense" | "bpsense";

export interface Me {
  user_id: string;
  email: string | null;
  name: string | null;
  role: Role;
}

export interface User {
  user_id: string;
  email: string | null;
  name: string | null;
  role: Role;
  env: string | null;
}

export interface UsersPage {
  roles: Role[];
  users: User[];
}

export interface DoctorOption {
  user_id: string;
  name: string | null;
  email: string | null;
}

export interface Patient {
  id: string;
  name: string;
  bed: string;
  age: number | null;
  sex: string | null;
  diagnosis: string | null;
  attending_doctor_id: string | null;
  attending_doctor_name: string | null;
  simulator_enabled: boolean;
  simulator_scenario: string;
  archived: boolean;
  created_at: string;
}

export interface Device {
  id: string;
  type: DeviceType;
  label: string;
  serial: string;
  patient_id: string | null;
  status: string; // online | offline
  battery: number;
  created_at: string;
}

export interface Reading {
  id: string;
  device_id: string;
  device_type: DeviceType;
  patient_id: string | null;
  metrics: Record<string, number>;
  severity: Severity;
  source: string; // device | simulator
  recorded_at: string;
}

export interface Alert {
  id: string;
  patient_id: string | null;
  patient_name: string;
  device_id: string;
  device_type: DeviceType;
  severity: "danger" | "intermediate";
  metric_key: string;
  message: string;
  value: string;
  status: "active" | "acknowledged";
  acknowledged_by: string | null;
  acknowledged_by_name: string | null;
  acknowledged_at: string | null;
  email_sent: boolean;
  email_recipients: string[];
  created_at: string;
}

export interface PatientCard extends Patient {
  devices: Device[];
  latest_readings: Partial<Record<DeviceType, Reading>>;
  worst_severity: Severity;
  active_alert_count: number;
}

export interface PatientDetail {
  patient: PatientCard;
  readings: Reading[];
  alerts: Alert[];
}

export interface SimulatorStatus {
  enabled: boolean;
  interval_seconds: number;
}
