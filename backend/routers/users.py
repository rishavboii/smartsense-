"""Role management + current-user endpoints. Guards every admin route with require_role."""

from fastapi import APIRouter, Depends, HTTPException

from lib.authz import IN_ENV, RANK, ROLES, current_member, effective_role, require_role
from lib.db import db
from models.schemas import Me, RoleUpdate, User, UsersPage

router = APIRouter()


@router.get("/me", response_model=Me)
async def me(member: dict = Depends(current_member)):
    return Me(user_id=member["user_id"], email=member.get("email"),
              name=member.get("name"), role=member["role"])


@router.get("/doctors")
async def list_doctors(member: dict = Depends(current_member)):
    """Lightweight attending-doctor options for patient assignment (no roles exposed)."""
    docs = await db.users.find({"role": "doctor", **IN_ENV},
                               {"_id": 0, "user_id": 1, "name": 1, "email": 1}).to_list(200)
    return docs


@router.get("/users", response_model=UsersPage)
async def list_users(admin: dict = Depends(require_role("admin"))):
    people = await db.users.find(IN_ENV, {"_id": 0}).to_list(1000)
    return UsersPage(
        roles=[r for r in ROLES if RANK[r] <= RANK[admin["role"]]],
        users=[User(**{**p, "role": effective_role(p.get("role"))}) for p in people],
    )


@router.patch("/users/{user_id}/role")
async def set_role(user_id: str, body: RoleUpdate, admin: dict = Depends(require_role("admin"))):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(status_code=403, detail="Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if target is None:
        raise HTTPException(status_code=404, detail="Not found")
    if (effective_role(target.get("role")) == "admin" and body.role != "admin"
            and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1):
        raise HTTPException(status_code=409, detail="Keep at least one admin")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role}})
    return {"user_id": user_id, "role": body.role}
