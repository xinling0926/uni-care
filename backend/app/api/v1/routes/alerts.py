from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from datetime import datetime, timezone
import uuid

from app.db.database import get_db
from app.core.deps import get_current_user, require_role
from app.models.patient import PatientMember
from app.models.alert import Alert
from app.models.offline import OfflinePeriod
from app.models.user import User
from app.schemas.alert import AlertOut, OfflinePeriodCreate, OfflinePeriodOut

router = APIRouter(tags=["alerts"])


@router.get("/patients/{patient_id}/alerts", response_model=list[AlertOut])
async def list_alerts(patient_id: uuid.UUID, unread_only: bool = False, limit: int = 20, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    query = select(Alert).where(Alert.patient_id == patient_id)
    if unread_only:
        query = query.where(Alert.is_read == False)
    result = await db.execute(query.order_by(Alert.triggered_at.desc()).limit(limit))
    return result.scalars().all()


@router.put("/alerts/{alert_id}/read", response_model=AlertOut)
async def mark_read(alert_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(Alert).where(Alert.id == alert_id))
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(404, "NOT_FOUND")
    alert.is_read = True
    await db.commit()
    await db.refresh(alert)
    return alert


@router.put("/patients/{patient_id}/alerts/read-all", status_code=204)
async def mark_all_read(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    await db.execute(update(Alert).where(Alert.patient_id == patient_id, Alert.is_read == False).values(is_read=True))
    await db.commit()


@router.post("/patients/{patient_id}/offline-periods", response_model=OfflinePeriodOut, status_code=201)
async def create_offline_period(patient_id: uuid.UUID, body: OfflinePeriodCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    period = OfflinePeriod(caregiver_id=user.id, patient_id=patient_id, **body.model_dump())
    db.add(period)
    await db.commit()
    await db.refresh(period)
    return period


@router.get("/patients/{patient_id}/offline-periods", response_model=list[OfflinePeriodOut])
async def list_offline_periods(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    result = await db.execute(select(OfflinePeriod).where(OfflinePeriod.patient_id == patient_id, OfflinePeriod.end_time >= datetime.now(timezone.utc)))
    return result.scalars().all()


@router.delete("/offline-periods/{period_id}", status_code=204)
async def delete_offline_period(period_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(OfflinePeriod).where(OfflinePeriod.id == period_id))
    period = result.scalar_one_or_none()
    if period:
        await db.delete(period)
        await db.commit()


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
