"""Threshold evaluation for the three SmartSense device families.

CamelCase metric keys mirror frontend/src/lib/types.ts — keep the two in sync.
"""

from dataclasses import dataclass

DANGER = "danger"
INTERMEDIATE = "intermediate"
FINE = "fine"


@dataclass
class Finding:
    severity: str
    metric_key: str
    message: str
    value: str


def _f(metrics: dict, key: str) -> float | None:
    try:
        v = metrics.get(key)
        return None if v is None else float(v)
    except (TypeError, ValueError):
        return None


def evaluate(device_type: str, metrics: dict) -> list[Finding]:
    """Every out-of-range vital becomes one Finding; empty list = all fine."""
    findings: list[Finding] = []

    if device_type == "dripsense":
        volume = _f(metrics, "volumeRemaining")
        flow = _f(metrics, "flowRate")
        if volume is not None:
            if volume <= 10:
                findings.append(Finding(DANGER, "volumeRemaining",
                                        f"IV bag nearly empty — {volume:.0f}% remaining", f"{volume:.0f}%"))
            elif volume <= 25:
                findings.append(Finding(INTERMEDIATE, "volumeRemaining",
                                        f"IV bag running low — {volume:.0f}% remaining", f"{volume:.0f}%"))
        if flow is not None:
            if flow > 150:
                findings.append(Finding(DANGER, "flowRate",
                                        f"IV flow rate critically high at {flow:.0f} mL/hr", f"{flow:.0f} mL/hr"))
            elif flow < 30:
                findings.append(Finding(INTERMEDIATE, "flowRate",
                                        f"IV flow rate low at {flow:.0f} mL/hr — possible occlusion", f"{flow:.0f} mL/hr"))

    elif device_type == "oxygensense":
        spo2 = _f(metrics, "spo2")
        pulse = _f(metrics, "pulseRate")
        cylinder = _f(metrics, "cylinderPressure")
        if spo2 is not None:
            if spo2 < 92:
                findings.append(Finding(DANGER, "spo2", f"SpO2 critically low at {spo2:.0f}%", f"{spo2:.0f}%"))
            elif spo2 < 95:
                findings.append(Finding(INTERMEDIATE, "spo2", f"SpO2 below target at {spo2:.0f}%", f"{spo2:.0f}%"))
        if cylinder is not None:
            if cylinder < 20:
                findings.append(Finding(DANGER, "cylinderPressure",
                                        f"Oxygen cylinder nearly empty ({cylinder:.0f} psi)", f"{cylinder:.0f} psi"))
            elif cylinder < 40:
                findings.append(Finding(INTERMEDIATE, "cylinderPressure",
                                        f"Oxygen cylinder low ({cylinder:.0f} psi)", f"{cylinder:.0f} psi"))
        if pulse is not None:
            if pulse > 130 or pulse < 50:
                findings.append(Finding(DANGER, "pulseRate", f"Heart rate critical at {pulse:.0f} bpm", f"{pulse:.0f} bpm"))
            elif pulse > 115:
                findings.append(Finding(INTERMEDIATE, "pulseRate", f"Heart rate elevated at {pulse:.0f} bpm", f"{pulse:.0f} bpm"))

    elif device_type == "bpsense":
        systolic = _f(metrics, "systolic")
        diastolic = _f(metrics, "diastolic")
        heart = _f(metrics, "heartRate")
        if systolic is not None and diastolic is not None:
            ratio = f"{systolic:.0f}/{diastolic:.0f}"
            if systolic >= 160 or diastolic >= 100:
                findings.append(Finding(DANGER, "systolic", f"Hypertensive crisis — {ratio} mmHg", ratio))
            elif systolic < 90:
                findings.append(Finding(DANGER, "systolic", f"Hypotension — {ratio} mmHg", ratio))
            elif systolic >= 140 or diastolic >= 90:
                findings.append(Finding(INTERMEDIATE, "systolic", f"Blood pressure elevated — {ratio} mmHg", ratio))
        if heart is not None:
            if heart > 130 or heart < 45:
                findings.append(Finding(DANGER, "heartRate", f"Heart rate critical at {heart:.0f} bpm", f"{heart:.0f} bpm"))
            elif heart > 115:
                findings.append(Finding(INTERMEDIATE, "heartRate", f"Heart rate elevated at {heart:.0f} bpm", f"{heart:.0f} bpm"))

    return findings


def worst(findings: list[Finding]) -> str:
    if any(f.severity == DANGER for f in findings):
        return DANGER
    if any(f.severity == INTERMEDIATE for f in findings):
        return INTERMEDIATE
    return FINE
