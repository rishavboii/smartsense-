"""Patient roster, ward matrix, clinical detail, and the CSV audit export."""

import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse

from lib.authz import current_member, require_role
from lib.db import db
from lib.vitals import DANGER, FINE, INTERMEDIATE
from models.schemas import (Alert, Device, PatientCard, PatientCreate, PatientDetail,
                            PatientUpdate, Reading)

router = APIRouter()

METRIC_ORDER = {
    "dripsense": ["flowRate", "dripRate", "volumeRemaining"],
    "oxygensense": ["spo2", "pulseRate", "o2FlowSupply", "cylinderPressure"],
    "bpsense": ["systolic", "diastolic", "map", "heartRate"],
}


async def _card_for(patient: dict, devices: list[dict]) -> PatientCard:
    """Compose one ward tile: latest reading per device type + live triage state."""
    card = PatientCard(**patient)
    card.devices = [Device(**d) for d in devices]
    latest: dict[str, Reading] = {}
    for d in devices:
        r = await db.readings.find_one({"device_id": d["id"]}, sort=[("recorded_at", -1)])
        if r:
            latest[d["type"]] = Reading(**r)
    card.latest_readings = latest

    alerts = await db.alerts.find({"patient_id": patient["id"], "status": "active"}).to_list(100)
    card.active_alert_count = len(alerts)
    worst = FINE
    for a in alerts:
        if a["severity"] == DANGER:
            worst = DANGER
            break
        if a["severity"] == INTERMEDIATE:
            worst = INTERMEDIATE
    card.worst_severity = worst
    return card


@router.get("/patients", response_model=list[PatientCard])
async def list_patients(member: dict = Depends(current_member)):
    patients = await db.patients.find({"archived": {"$ne": True}}).sort("created_at", 1).to_list(200)
    cards = []
    for p in patients:
        devices = await db.devices.find({"patient_id": p["id"]}).to_list(50)
        cards.append(await _card_for(p, devices))
    return cards


@router.post("/patients", response_model=PatientCard, status_code=201)
async def create_patient(body: PatientCreate, member: dict = Depends(require_role("admin", "doctor"))):
    doc = body.model_dump()
    if body.attending_doctor_id:
        doc_user = await db.users.find_one({"user_id": body.attending_doctor_id}, {"name": 1, "_id": 0})
        doc["attending_doctor_name"] = (doc_user or {}).get("name")
    patient = Patient(**doc)
    await db.patients.insert_one(patient.model_dump())
    return PatientCard(**patient.model_dump())


@router.get("/patients/{patient_id}", response_model=PatientDetail)
async def patient_detail(patient_id: str, member: dict = Depends(current_member), limit: int = 240):
    p = await db.patients.find_one({"id": patient_id})
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found")
    devices = await db.devices.find({"patient_id": patient_id}).to_list(50)
    card = await _card_for(p, devices)
    readings = await db.readings.find({"patient_id": patient_id}) \
        .sort("recorded_at", -1).to_list(min(max(limit, 1), 1000))
    alerts = await db.alerts.find({"patient_id": patient_id}).sort("created_at", -1).to_list(200)
    return PatientDetail(patient=card,
                         readings=[Reading(**r) for r in readings],
                         alerts=[Alert(**a) for a in alerts])


@router.patch("/patients/{patient_id}", response_model=PatientCard)
async def update_patient(patient_id: str, body: PatientUpdate,
                         member: dict = Depends(require_role("admin", "doctor"))):
    p = await db.patients.find_one({"id": patient_id})
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found")
    updates = body.model_dump(exclude_unset=True)
    if updates.get("attending_doctor_id"):
        doc_user = await db.users.find_one({"user_id": updates["attending_doctor_id"]}, {"name": 1, "_id": 0})
        updates["attending_doctor_name"] = (doc_user or {}).get("name")
    if updates:
        await db.patients.update_one({"id": patient_id}, {"$set": updates})
    p = await db.patients.find_one({"id": patient_id})
    devices = await db.devices.find({"patient_id": patient_id}).to_list(50)
    return await _card_for(p, devices)


@router.delete("/patients/{patient_id}", status_code=204)
async def delete_patient(patient_id: str, member: dict = Depends(require_role("admin"))):
    """Archive a patient (soft delete, admin-only, explicit action): the archived
    readings, alerts and email audit records are kept for clinical review."""
    result = await db.patients.update_one({"id": patient_id}, {"$set": {"archived": True}})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Patient not found")
    await db.devices.update_many({"patient_id": patient_id}, {"$set": {"patient_id": None}})


@router.get("/patients/{patient_id}/export")
async def export_csv(patient_id: str, member: dict = Depends(current_member)):
    """RFC 4180 CSV audit export of the full archived reading log."""
    p = await db.patients.find_one({"id": patient_id})
    if not p:
        raise HTTPException(status_code=404, detail="Patient not found")
    devices = {d["id"]: d for d in await db.devices.find({"patient_id": patient_id}).to_list(50)}
    readings = await db.readings.find({"patient_id": patient_id}).sort("recorded_at", 1).to_list(5000)

    keys: list[str] = []
    for dtype in ("dripsense", "oxygensense", "bpsense"):
        for k in METRIC_ORDER[dtype]:
            if k not in keys and any(r.get("metrics", {}).get(k) is not None for r in readings):
                keys.append(k)

    buf = io.StringIO()
    writer = csv.writer(buf)  # excel dialect == RFC 4180
    writer.writerow(["recorded_at", "device_type", "device_label", "severity", "source", *keys])
    for r in readings:
        d = devices.get(r.get("device_id"), {})
        metrics = r.get("metrics", {})
        recorded = r.get("recorded_at")
        writer.writerow([
            recorded.isoformat() if isinstance(recorded, datetime) else "",
            r.get("device_type", ""), d.get("label", ""), r.get("severity", ""), r.get("source", ""),
            *[("" if metrics.get(k) is None else metrics[k]) for k in keys],
        ])
    filename = f"smartsense-{p['name'].lower().replace(' ', '-')}-{datetime.now(timezone.utc).strftime('%Y%m%d')}.csv"
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="{filename}"'})
