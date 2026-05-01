from __future__ import annotations
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import date, datetime
import uuid

from app.db.database import get_db
from app.core.deps import get_current_user, require_role
from app.models.patient import PatientMember
from app.models.health import HealthRecord
from app.models.user import User
from app.schemas.health import HealthRecordCreate, HealthRecordOut
from app.workers.events import emit

router = APIRouter(tags=["health"])


@router.post("/patients/{patient_id}/health-records", response_model=HealthRecordOut, status_code=201)
async def create_health_record(patient_id: uuid.UUID, body: HealthRecordCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    data = body.model_dump()
    if data.get("recorded_at") is None:
        data["recorded_at"] = datetime.utcnow()
    record = HealthRecord(patient_id=patient_id, recorded_by=user.id, **data)
    db.add(record)
    await db.commit()
    await db.refresh(record)
    await emit("health.recorded", {"patient_id": str(patient_id), "record_id": str(record.id)})
    return record


@router.get("/patients/{patient_id}/health-records", response_model=list[HealthRecordOut])
async def list_health_records(patient_id: uuid.UUID, start_date: date | None = None, end_date: date | None = None, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    query = select(HealthRecord).where(HealthRecord.patient_id == patient_id)
    if start_date:
        query = query.where(HealthRecord.date >= start_date)
    if end_date:
        query = query.where(HealthRecord.date <= end_date)
    result = await db.execute(query.order_by(HealthRecord.recorded_at.asc()))
    return result.scalars().all()


@router.put("/health-records/{record_id}", response_model=HealthRecordOut)
async def update_health_record(record_id: uuid.UUID, body: HealthRecordCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(HealthRecord).where(HealthRecord.id == record_id))
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(404, "NOT_FOUND")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(record, k, v)
    await db.commit()
    await db.refresh(record)
    return record


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
