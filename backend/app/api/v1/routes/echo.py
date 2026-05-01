from __future__ import annotations
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import date
import uuid

from app.db.database import get_db
from app.core.deps import get_current_user, require_role
from app.models.patient import PatientMember
from app.models.echo import Encouragement, RehabCheckin
from app.models.user import User
from app.schemas.echo import EncouragementCreate, EncouragementOut, RehabCheckinCreate, RehabCheckinOut
from app.workers.events import emit

router = APIRouter(tags=["echo"])


@router.post("/patients/{patient_id}/echo/encouragements", response_model=EncouragementOut, status_code=201)
async def create_encouragement(patient_id: uuid.UUID, body: EncouragementCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver", "family"))):
    await _assert_member(patient_id, user.id, db)
    enc = Encouragement(patient_id=patient_id, sent_by=user.id, **body.model_dump())
    db.add(enc)
    await db.commit()
    await db.refresh(enc)
    await emit("encourage.sent", {"patient_id": str(patient_id), "encouragement_id": str(enc.id), "scheduled_date": str(body.scheduled_date)})
    return enc


@router.get("/patients/{patient_id}/echo/encouragements", response_model=list[EncouragementOut])
async def list_encouragements(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    result = await db.execute(select(Encouragement).where(Encouragement.patient_id == patient_id).order_by(Encouragement.scheduled_date))
    return result.scalars().all()


@router.post("/patients/{patient_id}/echo/rehab-checkins", response_model=RehabCheckinOut, status_code=201)
async def create_rehab_checkin(patient_id: uuid.UUID, body: RehabCheckinCreate, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    checkin = RehabCheckin(patient_id=patient_id, **body.model_dump())
    db.add(checkin)
    await db.commit()
    await db.refresh(checkin)
    return checkin


@router.get("/patients/{patient_id}/echo/rehab-checkins", response_model=list[RehabCheckinOut])
async def list_rehab_checkins(patient_id: uuid.UUID, start_date: date | None = None, end_date: date | None = None, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    query = select(RehabCheckin).where(RehabCheckin.patient_id == patient_id)
    if start_date:
        query = query.where(func.date(RehabCheckin.checked_at) >= start_date)
    if end_date:
        query = query.where(func.date(RehabCheckin.checked_at) <= end_date)
    result = await db.execute(query.order_by(RehabCheckin.checked_at.desc()))
    total = result.scalars().all()
    return total


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
