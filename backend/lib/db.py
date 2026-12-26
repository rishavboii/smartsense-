"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
        IndexModel([("role", ASCENDING), ("env", ASCENDING)], name="role_env"),
    ],
    "patients": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("name", ASCENDING), ("bed", ASCENDING)], name="name_bed"),
    ],
    "devices": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("serial", ASCENDING)], name="serial", unique=True),
        IndexModel([("pairing_key", ASCENDING)], name="pairing_key", unique=True),
        IndexModel([("patient_id", ASCENDING)], name="patient_id"),
    ],
    "readings": [
        IndexModel([("patient_id", ASCENDING), ("recorded_at", DESCENDING)], name="patient_recorded"),
        IndexModel([("device_id", ASCENDING), ("recorded_at", DESCENDING)], name="device_recorded"),
    ],
    "alerts": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("status", ASCENDING), ("created_at", DESCENDING)], name="status_created"),
        IndexModel([("patient_id", ASCENDING), ("created_at", DESCENDING)], name="patient_created"),
    ],
    "alert_emails": [
        IndexModel([("patient_id", ASCENDING), ("device_id", ASCENDING), ("sent_at", DESCENDING)],
                   name="throttle_lookup"),
    ],
    "settings": [],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
