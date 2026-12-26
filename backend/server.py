"""SmartSense — connected clinical monitoring API.

Every route hangs off api_router (prefix /api); the router include below is the last
route registration in this file.
"""

import asyncio
import logging
import os
from contextlib import asynccontextmanager, suppress
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, APIRouter
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

from lib.db import client, db, ensure_indexes
from lib import simulator

try:  # launched as `backend.server` (the default)
    from backend.clerk_auth import clerk_router
except ModuleNotFoundError:  # launched from inside backend/ as `server`
    from clerk_auth import clerk_router

from routers import alerts, devices, patients, simulator as simulator_routes, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = asyncio.create_task(ensure_indexes())  # background: a big index build must not block boot
    simulator.start()  # demo telemetry feed, ticking every few seconds
    yield
    await simulator.stop()
    app.state.index_task.cancel()  # stop a build still running before its client closes
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


app = FastAPI(lifespan=lifespan)

api_router = APIRouter(prefix="/api")

api_router.include_router(users.router)
api_router.include_router(patients.router)
api_router.include_router(devices.router)
api_router.include_router(alerts.router)
api_router.include_router(simulator_routes.router)


@api_router.get("/")
async def root():
    return {"message": "SmartSense API is running"}


# /api/clerk/config and the /api/__clerk production relay
app.include_router(clerk_router)

# Include the router in the main app — no route may be registered after this line
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)
