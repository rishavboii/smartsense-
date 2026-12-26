"""Device registry + the real-device reading intake endpoint (pairing-key auth)."""

import secrets

from fastapi import APIRouter, Depends, HTTPException

from lib import pipeline
from lib.authz import current_member, require_role
from lib.db import db
from models.schemas import Device, DeviceCreate, DeviceReadingIn, DeviceUpdate, Reading

router = APIRouter()

SERIAL_PREFIX = {"dripsense": "DRP", "oxygensense": "OXS", "bpsense": "BPS"}


@router.get("/devices", response_model=list[Device])
async def list_devices(member: dict = Depends(current_member)):
    docs = await db.devices.find().sort("created_at", 1).to_list(500)
    return [Device(**d) for d in docs]


@router.post("/devices", response_model=Device, status_code=201)
async def create_device(body: DeviceCreate, member: dict = Depends(require_role("admin", "doctor"))):
    if body.type not in SERIAL_PREFIX:
        raise HTTPException(status_code=422, detail="type must be dripsense, oxygensense or bpsense")
    if body.patient_id and not await db.patients.find_one({"id": body.patient_id}):
        raise HTTPException(status_code=404, detail="Patient not found")
    device = Device(
        type=body.type, label=body.label, patient_id=body.patient_id,
        serial=f"{SERIAL_PREFIX[body.type]}-{secrets.token_hex(3).upper()}",
        battery=float(secrets.randbelow(40) + 60),
    )
    doc = device.model_dump()
    doc["pairing_key"] = secrets.token_hex(16)  # the device's own credential — never shown in lists
    await db.devices.insert_one(doc)
    return Device(**doc)


@router.patch("/devices/{device_id}", response_model=Device)
async def update_device(device_id: str, body: DeviceUpdate,
                        member: dict = Depends(require_role("admin", "doctor"))):
    device = await db.devices.find_one({"id": device_id})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    updates = body.model_dump(exclude_unset=True)
    if updates.get("patient_id") and not await db.patients.find_one({"id": updates["patient_id"]}):
        raise HTTPException(status_code=404, detail="Patient not found")
    if updates:
        await db.devices.update_one({"id": device_id}, {"$set": updates})
    doc = await db.devices.find_one({"id": device_id})
    return Device(**doc)


@router.delete("/devices/{device_id}", status_code=204)
async def delete_device(device_id: str, member: dict = Depends(require_role("admin"))):
    if (await db.devices.delete_one({"id": device_id})).deleted_count == 0:
        raise HTTPException(status_code=404, detail="Device not found")


@router.get("/devices/{device_id}/pairing-key")
async def get_pairing_key(device_id: str, member: dict = Depends(require_role("admin", "doctor"))):
    """The credential a real device uses for POST /api/readings — admin/doctor eyes only."""
    device = await db.devices.find_one({"id": device_id}, {"pairing_key": 1, "_id": 0})
    if not device:
        raise HTTPException(status_code=404, detail="Device not found")
    return {"pairing_key": device["pairing_key"]}


@router.post("/readings", response_model=Reading)
async def device_intake(body: DeviceReadingIn):
    """Real-device intake. The pairing key is the device's own scoped credential."""
    device = await db.devices.find_one({"pairing_key": body.device_key})
    if not device:
        raise HTTPException(status_code=401, detail="Unknown device pairing key")
    reading, _ = await pipeline.process_reading(device, body.metrics, source="device")
    return Reading(**reading)
