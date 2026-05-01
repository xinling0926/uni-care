from __future__ import annotations
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import date
from pathlib import Path
import uuid

from app.db.database import get_db
from app.core.deps import get_current_user, require_role
from app.models.patient import PatientMember
from app.models.wound import WoundRecord
from app.models.user import User
from app.schemas.wound import WoundRecordCreate, WoundRecordOut

router = APIRouter(tags=["wound"])

UPLOAD_DIR = Path("/tmp/uni-care-uploads")


@router.post("/upload/photo")
async def upload_photo(image: UploadFile = File(...), user: User = Depends(require_role("caregiver"))):
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    ext = image.filename.rsplit(".", 1)[-1] if image.filename and "." in image.filename else "jpg"
    filename = f"{uuid.uuid4()}.{ext}"
    content = await image.read()
    with open(UPLOAD_DIR / filename, "wb") as f:
        f.write(content)
    return {"url": f"/uploads/{filename}"}


@router.post("/patients/{patient_id}/wound-records", response_model=WoundRecordOut, status_code=201)
async def create_wound_record(patient_id: uuid.UUID, body: WoundRecordCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    record = WoundRecord(patient_id=patient_id, recorded_by=user.id, **body.model_dump())
    db.add(record)
    await db.commit()
    await db.refresh(record)
    return record


@router.get("/patients/{patient_id}/wound-records", response_model=list[WoundRecordOut])
async def list_wound_records(patient_id: uuid.UUID, start_date: date | None = None, end_date: date | None = None, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    query = select(WoundRecord).where(WoundRecord.patient_id == patient_id)
    if start_date:
        query = query.where(WoundRecord.date >= start_date)
    if end_date:
        query = query.where(WoundRecord.date <= end_date)
    result = await db.execute(query.order_by(WoundRecord.recorded_at.desc()))
    return result.scalars().all()


@router.delete("/wound-records/{record_id}", status_code=204)
async def delete_wound_record(record_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(WoundRecord).where(WoundRecord.id == record_id))
    record = result.scalar_one_or_none()
    if record:
        await db.delete(record)
        await db.commit()


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
