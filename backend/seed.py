"""Seed demo patients + devices. Run once: cd /app/backend && python seed.py"""

import asyncio
import secrets
import uuid
from datetime import datetime, timezone

from lib.db import db, ensure_indexes

PATIENTS = [
    {"name": "Anaya Sharma", "bed": "4", "age": 54, "sex": "F",
     "diagnosis": "Post-operative cardiac monitoring"},
    {"name": "Mohit Verma", "bed": "7", "age": 61, "sex": "M",
     "diagnosis": "COPD exacerbation — oxygen therapy"},
    {"name": "Li Wei", "bed": "12", "age": 47, "sex": "M",
     "diagnosis": "Hypertension observation"},
    {"name": "Grace Okafor", "bed": "15", "age": 38, "sex": "F",
     "diagnosis": "IV antibiotic course"},
]

DEVICE_TYPES = [
    ("dripsense", "DripSense IV Pump", "DRP"),
    ("oxygensense", "OxygenSense SpO2 Monitor", "OXS"),
    ("bpsense", "BPSense BP Telemetry Cuff", "BPS"),
]


async def main() -> None:
    for p in PATIENTS:
        await db.patients.update_one(
            {"name": p["name"], "bed": p["bed"]},
            {"$setOnInsert": {**p, "id": str(uuid.uuid4()), "simulator_enabled": True,
                              "simulator_scenario": "normal",
                              "created_at": datetime.now(timezone.utc)}},
            upsert=True,
        )
    patients = await db.patients.find().to_list(100)
    for patient in patients:
        for dtype, label, prefix in DEVICE_TYPES:
            await db.devices.update_one(
                {"serial": f"{prefix}-{patient['bed'].zfill(3)}"},
                {"$setOnInsert": {
                    "id": str(uuid.uuid4()), "type": dtype, "label": label,
                    "serial": f"{prefix}-{patient['bed'].zfill(3)}",
                    "patient_id": patient["id"], "status": "online", "battery": 88.0,
                    "pairing_key": secrets.token_hex(16), "sim_state": {},
                    "created_at": datetime.now(timezone.utc),
                }},
                upsert=True,
            )
    await db.settings.update_one({"_id": "simulator"}, {"$setOnInsert": {"enabled": True}}, upsert=True)
    await ensure_indexes()
    counts = {name: await db[name].count_documents({})
              for name in ("patients", "devices", "alerts", "readings")}
    print("seeded:", counts)


if __name__ == "__main__":
    asyncio.run(main())
