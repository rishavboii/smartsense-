"""Demo simulator controls: global toggle + per-patient clinical scenario presets."""

from fastapi import APIRouter, Depends, HTTPException

from lib.authz import current_member, require_role
from lib.db import db
from lib.simulator import INTERVAL_SECONDS, SCENARIOS
from models.schemas import ScenarioUpdate, SimulatorStatus, SimulatorToggle

router = APIRouter()


@router.get("/simulator", response_model=SimulatorStatus)
async def simulator_status(member: dict = Depends(current_member)):
    settings = await db.settings.find_one({"_id": "simulator"}) or {"enabled": True}
    return SimulatorStatus(enabled=settings.get("enabled", True), interval_seconds=INTERVAL_SECONDS)


@router.post("/simulator/toggle", response_model=SimulatorStatus)
async def toggle(body: SimulatorToggle, member: dict = Depends(require_role("admin", "doctor"))):
    await db.settings.update_one({"_id": "simulator"}, {"$set": {"enabled": body.enabled}}, upsert=True)
    return SimulatorStatus(enabled=body.enabled, interval_seconds=INTERVAL_SECONDS)


@router.post("/simulator/scenario")
async def set_scenario(body: ScenarioUpdate, member: dict = Depends(current_member)):
    if body.scenario not in SCENARIOS:
        raise HTTPException(status_code=422, detail=f"scenario must be one of: {', '.join(SCENARIOS)}")
    patient = await db.patients.find_one({"id": body.patient_id})
    if not patient:
        raise HTTPException(status_code=404, detail="Patient not found")
    await db.patients.update_one({"id": body.patient_id},
                                 {"$set": {"simulator_scenario": body.scenario}})
    if body.scenario == "normal":
        # reset device baselines so "Normal rhythm" returns the ward to green immediately
        await db.devices.update_many({"patient_id": body.patient_id}, {"$set": {"sim_state": {}}})
    return {"patient_id": body.patient_id, "scenario": body.scenario}
