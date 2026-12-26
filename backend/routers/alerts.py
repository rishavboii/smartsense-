"""Live alert feed + acknowledgment."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from lib.authz import current_member
from lib.db import db
from models.schemas import Alert

router = APIRouter()


@router.get("/alerts", response_model=list[Alert])
async def list_alerts(member: dict = Depends(current_member), status: str | None = None,
                      severity: str | None = None, patient_id: str | None = None, limit: int = 100):
    query: dict = {}
    if status:
        query["status"] = status
    if severity:
        query["severity"] = severity
    if patient_id:
        query["patient_id"] = patient_id
    docs = await db.alerts.find(query).sort("created_at", -1).to_list(min(max(limit, 1), 500))
    return [Alert(**a) for a in docs]


@router.post("/alerts/{alert_id}/acknowledge", response_model=Alert)
async def acknowledge(alert_id: str, member: dict = Depends(current_member)):
    alert = await db.alerts.find_one({"id": alert_id})
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.get("status") == "active":
        await db.alerts.update_one({"id": alert_id}, {"$set": {
            "status": "acknowledged",
            "acknowledged_by": member["user_id"],
            "acknowledged_by_name": member.get("name") or "Staff",
            "acknowledged_at": datetime.now(timezone.utc),
        }})
    doc = await db.alerts.find_one({"id": alert_id})
    return Alert(**doc)
