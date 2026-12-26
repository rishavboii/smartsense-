"""Reading intake -> severity evaluation -> archived record -> live alert -> RED email."""

import logging
import uuid
from datetime import datetime, timedelta, timezone
from html import escape

import emailer
from lib.db import db
from lib.vitals import DANGER, Finding, evaluate, worst

logger = logging.getLogger(__name__)

# Managed email allows ~10 sends / 10 min: one RED email per patient+device per window,
# addressed to the attending doctor AND all nurses in a single batched send.
EMAIL_THROTTLE = timedelta(minutes=10)
# After staff acknowledge an alert, hold the same patient+device+metric silent for a window.
ACK_COOLDOWN = timedelta(minutes=10)


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_aware(dt: datetime | None) -> datetime | None:
    """Motor hands back naive UTC datetimes — normalise so comparisons never raise."""
    if dt is None or dt.tzinfo is not None:
        return dt
    return dt.replace(tzinfo=timezone.utc)


def _alert_doc(patient: dict, device: dict, finding: Finding) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "patient_id": patient["id"],
        "patient_name": patient["name"],
        "device_id": device["id"],
        "device_type": device["type"],
        "severity": finding.severity,
        "metric_key": finding.metric_key,
        "message": finding.message,
        "value": finding.value,
        "status": "active",
        "acknowledged_by": None,
        "acknowledged_by_name": None,
        "acknowledged_at": None,
        "email_sent": False,
        "email_recipients": [],
        "created_at": utcnow(),
    }


async def _recipients(patient: dict) -> list[str]:
    """Attending doctor + all nurses — server-side records only (G4)."""
    emails: list[str] = []
    doctor_id = patient.get("attending_doctor_id")
    if doctor_id:
        doc = await db.users.find_one({"user_id": doctor_id, "email": {"$ne": None}}, {"email": 1, "_id": 0})
        if doc and doc.get("email"):
            emails.append(doc["email"])
    async for nurse in db.users.find({"role": "nurse", "email": {"$ne": None}}, {"email": 1, "_id": 0}):
        if nurse.get("email") and nurse["email"] not in emails:
            emails.append(nurse["email"])
    return emails


def _red_alert_html(patient: dict, device: dict, alert: dict) -> str:
    name = escape(str(patient.get("name", "Patient")))
    bed = escape(str(patient.get("bed", "-")))
    message = escape(alert["message"])
    label = escape(str(device.get("label", device.get("serial", "device"))))
    dtype = escape(alert["device_type"])
    value = escape(alert["value"])
    stamp = escape(utcnow().strftime("%Y-%m-%d %H:%M UTC"))
    return (
        '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
        'style="background:#FEF2F2;padding:24px;font-family:Arial,sans-serif">'
        '<tr><td style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #FCA5A5;'
        'border-radius:8px;padding:24px">'
        '<p style="margin:0 0 4px;color:#B91C1C;font-weight:bold;font-size:13px;letter-spacing:1px">'
        'RED ALERT — CRITICAL DANGER</p>'
        f'<h2 style="margin:0 0 12px;color:#991B1B;font-size:20px">{message}</h2>'
        '<table role="presentation" cellpadding="6" style="font-size:14px;color:#0F172A">'
        f'<tr><td style="color:#64748B">Patient</td><td><strong>{name}</strong> (Bed {bed})</td></tr>'
        f'<tr><td style="color:#64748B">Device</td><td>{label} · {dtype}</td></tr>'
        f'<tr><td style="color:#64748B">Reading</td><td><strong>{value}</strong></td></tr>'
        f'<tr><td style="color:#64748B">Time</td><td>{stamp}</td></tr>'
        '</table>'
        '<p style="margin:16px 0 0;font-size:13px;color:#64748B">Open the SmartSense ward dashboard '
        'to review live telemetry and acknowledge this alert.</p>'
        '<p style="margin:12px 0 0;font-size:12px;color:#94A3B8">Sent by SmartSense. We never ask for '
        'your password or card details by email.</p>'
        '</td></tr></table>'
    )


async def _maybe_email_red_alert(patient: dict, device: dict, alert: dict) -> None:
    recent = await db.alert_emails.find_one({
        "patient_id": patient["id"], "device_id": device["id"],
        "sent_at": {"$gte": utcnow() - EMAIL_THROTTLE},
    })
    if recent:
        return
    recipients = await _recipients(patient)
    if not recipients:
        logger.info("RED alert %s has no email recipients on record; skipping send", alert["id"])
        return
    subject = f"RED ALERT — {alert['message']} · {patient['name']} (Bed {patient.get('bed', '-')})"
    try:
        await emailer.send_email(to=recipients, subject=subject,
                                 html=_red_alert_html(patient, device, alert),
                                 idempotency_key=f"red-{alert['id']}")
    except Exception as exc:  # an email failure must never break the reading pipeline
        logger.error("RED alert email failed: %s", exc)
        return
    await db.alert_emails.insert_one({
        "id": str(uuid.uuid4()), "alert_id": alert["id"], "patient_id": patient["id"],
        "device_id": device["id"], "recipients": recipients, "sent_at": utcnow(),
    })
    await db.alerts.update_one({"id": alert["id"]},
                               {"$set": {"email_sent": True, "email_recipients": recipients}})


async def process_reading(device: dict, metrics: dict, source: str = "device") -> tuple[dict, list[dict]]:
    """Store one reading, raise alerts for out-of-range vitals, email RED alerts.

    Returns (reading_doc, new_alert_docs). Both device intake and the simulator call this.
    """
    patient = await db.patients.find_one({"id": device.get("patient_id")}) if device.get("patient_id") else None
    findings = evaluate(device["type"], metrics)
    reading = {
        "id": str(uuid.uuid4()),
        "device_id": device["id"],
        "device_type": device["type"],
        "patient_id": device.get("patient_id"),
        "metrics": {k: float(v) for k, v in metrics.items()},
        "severity": worst(findings),
        "source": source,
        "recorded_at": utcnow(),
    }
    await db.readings.insert_one(reading)

    new_alerts: list[dict] = []
    if patient and findings:
        for finding in findings:
            existing = await db.alerts.find_one({
                "patient_id": patient["id"], "device_id": device["id"],
                "metric_key": finding.metric_key, "status": "active",
            })
            if existing:  # one live alert per patient+device+metric — refresh, don't stack
                await db.alerts.update_one({"id": existing["id"]},
                                           {"$set": {"value": finding.value, "message": finding.message,
                                                     "created_at": utcnow()}})
                continue
            cooled = await db.alerts.find_one({
                "patient_id": patient["id"], "device_id": device["id"], "metric_key": finding.metric_key,
                "status": "acknowledged", "acknowledged_at": {"$gte": utcnow() - ACK_COOLDOWN},
            })
            if cooled:  # staff just handled this exact alarm — hold it silent for a window
                continue
            alert = _alert_doc(patient, device, finding)
            await db.alerts.insert_one(alert)
            new_alerts.append(alert)
            if finding.severity == DANGER:
                await _maybe_email_red_alert(patient, device, alert)
    return reading, new_alerts
