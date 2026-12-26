"""API models. Every model here has a hand-written TS mirror in frontend/src/lib/types.ts."""

import uuid
from datetime import datetime, timezone

from pydantic import BaseModel, Field


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc)


# --- users / roles ---
class Me(BaseModel):
    user_id: str
    email: str | None = None
    name: str | None = None
    role: str


class User(BaseModel):
    user_id: str
    email: str | None = None
    name: str | None = None
    role: str
    env: str | None = None


class UsersPage(BaseModel):
    roles: list[str]
    users: list[User]


class RoleUpdate(BaseModel):
    role: str


# --- patients ---
class Patient(BaseModel):
    id: str = Field(default_factory=_uuid)
    name: str
    bed: str
    age: int | None = None
    sex: str | None = None
    diagnosis: str | None = None
    attending_doctor_id: str | None = None
    attending_doctor_name: str | None = None
    simulator_enabled: bool = True
    simulator_scenario: str = "normal"
    archived: bool = False  # soft delete — the audit record (readings, alerts) is never destroyed
    created_at: datetime = Field(default_factory=_now)


class PatientCreate(BaseModel):
    name: str
    bed: str
    age: int | None = None
    sex: str | None = None
    diagnosis: str | None = None
    attending_doctor_id: str | None = None


class PatientUpdate(BaseModel):
    name: str | None = None
    bed: str | None = None
    age: int | None = None
    sex: str | None = None
    diagnosis: str | None = None
    attending_doctor_id: str | None = None
    simulator_enabled: bool | None = None
    simulator_scenario: str | None = None


# --- devices & readings ---
class Device(BaseModel):
    id: str = Field(default_factory=_uuid)
    type: str  # dripsense | oxygensense | bpsense
    label: str
    serial: str
    patient_id: str | None = None
    status: str = "online"  # online | offline
    battery: float = 90
    created_at: datetime = Field(default_factory=_now)


class DeviceCreate(BaseModel):
    type: str
    label: str
    patient_id: str | None = None


class DeviceUpdate(BaseModel):
    label: str | None = None
    patient_id: str | None = None
    status: str | None = None


class DeviceReadingIn(BaseModel):
    device_key: str
    metrics: dict[str, float]


class Reading(BaseModel):
    id: str = Field(default_factory=_uuid)
    device_id: str
    device_type: str
    patient_id: str | None = None
    metrics: dict[str, float]
    severity: str  # fine | intermediate | danger
    source: str = "device"  # device | simulator
    recorded_at: datetime = Field(default_factory=_now)


# --- alerts ---
class Alert(BaseModel):
    id: str = Field(default_factory=_uuid)
    patient_id: str | None = None
    patient_name: str
    device_id: str
    device_type: str
    severity: str  # danger | intermediate
    metric_key: str
    message: str
    value: str
    status: str = "active"  # active | acknowledged
    acknowledged_by: str | None = None
    acknowledged_by_name: str | None = None
    acknowledged_at: datetime | None = None
    email_sent: bool = False
    email_recipients: list[str] = []
    created_at: datetime = Field(default_factory=_now)


# --- composed views ---
class PatientCard(Patient):
    devices: list[Device] = []
    latest_readings: dict[str, Reading] = {}  # device_type -> latest reading
    worst_severity: str = "fine"  # triage color: fine | intermediate | danger
    active_alert_count: int = 0


class PatientDetail(BaseModel):
    patient: PatientCard
    readings: list[Reading]
    alerts: list[Alert]


# --- simulator ---
class SimulatorToggle(BaseModel):
    enabled: bool


class ScenarioUpdate(BaseModel):
    patient_id: str
    scenario: str  # normal | hypoxia | iv_dry | bp_spike


class SimulatorStatus(BaseModel):
    enabled: bool
    interval_seconds: int
