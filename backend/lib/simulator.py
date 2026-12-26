"""Demo telemetry simulator: one reading per attached device every few seconds.

Scenarios (per patient, set from the UI):
  normal   — healthy rhythms, auto-refills IV bags and O2 cylinders
  hypoxia  — SpO2 drifts into the danger band (<92%)
  iv_dry   — IV bag drains into the danger band (<=10% remaining)
  bp_spike — blood pressure climbs into the intermediate band
"""

import asyncio
import logging
import random

from lib import pipeline
from lib.db import db

logger = logging.getLogger(__name__)

INTERVAL_SECONDS = 4
SCENARIOS = ("normal", "hypoxia", "iv_dry", "bp_spike")


def _metrics(device_type: str, scenario: str, sim_state: dict) -> tuple[dict, dict]:
    state = dict(sim_state)
    m: dict[str, float] = {}

    def blend(key: str, target: float, rate: float = 0.55, jitter: float = 1.0) -> float:
        current = float(state.get(key, target))
        value = current + (target - current) * rate + random.uniform(-jitter, jitter)
        state[key] = value
        return value

    if device_type == "dripsense":
        volume = float(state.get("volumeRemaining", 85.0))
        if scenario == "iv_dry":
            volume = max(3.0, volume - random.uniform(3.0, 6.0))
        elif scenario == "normal" and volume < 55:
            volume = 95.0  # bag swapped — back to green
        else:
            volume = max(0.0, volume - random.uniform(0.2, 0.8))
        state["volumeRemaining"] = volume
        flow_target = {"iv_dry": 42.0, "hypoxia": 88.0, "bp_spike": 95.0}.get(scenario, 88.0)
        flow = blend("flowRate", flow_target, 0.5, 6.0)
        m = {"flowRate": round(flow, 1), "dripRate": round(flow / 3.0), "volumeRemaining": round(volume, 1)}

    elif device_type == "oxygensense":
        spo2 = blend("spo2", 89.0 if scenario == "hypoxia" else 97.5, 0.6, 0.9)
        pulse = blend("pulseRate", {"hypoxia": 116.0, "bp_spike": 100.0}.get(scenario, 76.0), 0.5, 4.0)
        cylinder = max(5.0, float(state.get("cylinderPressure", 92.0)) - random.uniform(0.4, 1.2))
        if scenario == "normal" and cylinder < 35:
            cylinder = 96.0
        state["cylinderPressure"] = cylinder
        m = {"spo2": round(spo2), "pulseRate": round(pulse),
             "o2FlowSupply": 5.0 if scenario == "hypoxia" else 3.0, "cylinderPressure": round(cylinder)}

    elif device_type == "bpsense":
        if scenario == "bp_spike":
            syst, dias = blend("systolic", 150.0, 0.6, 4.0), blend("diastolic", 95.0, 0.6, 3.0)
        elif scenario == "hypoxia":
            syst, dias = blend("systolic", 128.0, 0.6, 4.0), blend("diastolic", 82.0, 0.6, 3.0)
        else:
            syst, dias = blend("systolic", 120.0, 0.6, 5.0), blend("diastolic", 78.0, 0.6, 3.0)
        heart = blend("heartRate", {"bp_spike": 112.0, "hypoxia": 108.0}.get(scenario, 74.0), 0.5, 4.0)
        syst, dias = max(70.0, syst), max(45.0, dias)
        m = {"systolic": round(syst), "diastolic": round(dias),
             "map": round((syst + 2 * dias) / 3), "heartRate": round(heart)}
    return m, state


async def tick() -> None:
    settings = await db.settings.find_one({"_id": "simulator"}) or {"enabled": True}
    if not settings.get("enabled", True):
        return
    patients = await db.patients.find({"simulator_enabled": {"$ne": False},
                                       "archived": {"$ne": True}}).to_list(100)
    for patient in patients:
        devices = await db.devices.find({"patient_id": patient["id"]}).to_list(20)
        for device in devices:
            scenario = patient.get("simulator_scenario", "normal")
            metrics, sim_state = _metrics(device["type"], scenario, device.get("sim_state", {}))
            battery = max(10.0, float(device.get("battery", 88.0)) - 0.02)
            await pipeline.process_reading(device, metrics, source="simulator")
            await db.devices.update_one({"id": device["id"]},
                                        {"$set": {"sim_state": sim_state, "battery": battery,
                                                  "status": "online", "last_reading_at": pipeline.utcnow()}})


async def _loop() -> None:
    while True:
        try:
            await tick()
        except Exception:  # one bad tick must never kill the demo feed
            logger.exception("simulator tick failed")
        await asyncio.sleep(INTERVAL_SECONDS)


_task: asyncio.Task | None = None


def start() -> None:
    global _task
    if _task is None or _task.done():
        _task = asyncio.create_task(_loop())


async def stop() -> None:
    global _task
    if _task is not None:
        _task.cancel()
        try:
            await _task
        except asyncio.CancelledError:
            pass
        _task = None
