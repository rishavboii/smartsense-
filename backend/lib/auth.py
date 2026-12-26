"""Role model + request identity. Roles live on the app's `users` docs keyed by Clerk user_id."""

import os

import requests
from fastapi import Depends, HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from clerk_auth import require_user
from lib.db import db

# Highest first; `admin` outranks doctors, who outrank nurses.
ROLES = ["admin", "doctor", "nurse"]
DEFAULT_ROLE = "nurse"
RETIRED_ROLES: dict[str, str] = {}  # removed role -> its replacement
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def _clerk_headers() -> dict:
    return {"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"}


def _clerk_user(user_id: str) -> dict:
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10, headers=_clerk_headers())
    r.raise_for_status()
    return r.json()


def _primary_email(profile: dict) -> str | None:
    emails = profile.get("email_addresses") or []
    primary_id = profile.get("primary_email_address_id")
    for e in emails:
        if e.get("id") == primary_id:
            return e["email_address"]
    return emails[0]["email_address"] if emails else None


def _profile_name(profile: dict) -> str:
    name = " ".join(p for p in [profile.get("first_name"), profile.get("last_name")] if p)
    return name or ((_primary_email(profile) or "Staff").split("@")[0])


async def current_member(user: dict = Depends(require_user)) -> dict:
    """The signed-in staff member with their role re-read from the DB every request."""
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):
        # First sign-in (or a user from before roles existed): resolve once against Clerk.
        profile = _clerk_user(uid)
        admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
        is_admin = any(
            e["email_address"].lower() in admins and (e.get("verification") or {}).get("status") == "verified"
            for e in profile.get("email_addresses") or []
        )
        role = "admin" if is_admin else DEFAULT_ROLE
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": {"role": role}})
        try:
            member = await db.users.find_one_and_update(
                {"user_id": uid},
                {"$setOnInsert": {"user_id": uid, "role": role, "email": _primary_email(profile),
                                  "name": _profile_name(profile), "env": ENV}},
                upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER,
            )
        except DuplicateKeyError:
            member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member.get("role"))}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return member
    return check
