from __future__ import annotations
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload
from datetime import datetime, timezone, date
import uuid

from app.db.database import get_db
from app.core.deps import get_current_user, require_role
from app.models.patient import PatientMember
from app.models.medical import MedicalOrder, Medication, MedicationLog, MedicationPhoto
from app.models.user import User
from app.schemas.medical import MedicalOrderCreate, MedicalOrderOut, MedicationCreate, MedicationOut, MedicationLogOut, StockUpdate, MedicationPhotoCreate, MedicationPhotoOut
from app.workers.events import emit

router = APIRouter(tags=["medical"])


# ── Medical Orders ──────────────────────────────────────────
@router.get("/patients/{patient_id}/medical-orders", response_model=list[MedicalOrderOut])
async def list_orders(patient_id: uuid.UUID, active_only: bool = True, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    query = select(MedicalOrder).where(MedicalOrder.patient_id == patient_id)
    if active_only:
        query = query.where(MedicalOrder.is_active == True)
    result = await db.execute(query.order_by(MedicalOrder.created_at.desc()))
    return result.scalars().all()


@router.post("/patients/{patient_id}/medical-orders", response_model=MedicalOrderOut, status_code=201)
async def create_order(patient_id: uuid.UUID, body: MedicalOrderCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    order = MedicalOrder(patient_id=patient_id, created_by=user.id, **body.model_dump())
    db.add(order)
    await db.commit()
    await db.refresh(order)
    return order


@router.put("/medical-orders/{order_id}", response_model=MedicalOrderOut)
async def update_order(order_id: uuid.UUID, body: MedicalOrderCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(MedicalOrder).where(MedicalOrder.id == order_id))
    order = result.scalar_one_or_none()
    if not order:
        raise HTTPException(404, "NOT_FOUND")
    for k, v in body.model_dump().items():
        setattr(order, k, v)
    await db.commit()
    await db.refresh(order)
    await emit("order.updated", {"patient_id": str(order.patient_id)})
    return order


@router.delete("/medical-orders/{order_id}", status_code=204)
async def delete_order(order_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(MedicalOrder).where(MedicalOrder.id == order_id))
    order = result.scalar_one_or_none()
    if order:
        order.is_active = False
        await db.commit()


# ── Medications ─────────────────────────────────────────────
@router.get("/patients/{patient_id}/medications", response_model=list[MedicationOut])
async def list_medications(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    result = await db.execute(
        select(Medication)
        .where(Medication.patient_id == patient_id, Medication.is_active == True)
        .options(selectinload(Medication.photos))
    )
    return result.scalars().all()


@router.post("/patients/{patient_id}/medications", response_model=MedicationOut, status_code=201)
async def create_medication(patient_id: uuid.UUID, body: MedicationCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    med = Medication(patient_id=patient_id, **body.model_dump())
    db.add(med)
    await db.commit()
    await db.refresh(med)
    return med


@router.put("/medications/{med_id}", response_model=MedicationOut)
async def update_medication(med_id: uuid.UUID, body: MedicationCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(Medication).where(Medication.id == med_id))
    med = result.scalar_one_or_none()
    if not med:
        raise HTTPException(404, "NOT_FOUND")
    for k, v in body.model_dump().items():
        setattr(med, k, v)
    await db.commit()
    await db.refresh(med)
    return med


@router.post("/medications/{med_id}/quick-confirm")
async def quick_confirm_medication(med_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    now = datetime.utcnow()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    pending = await db.execute(
        select(MedicationLog)
        .where(MedicationLog.medication_id == med_id, MedicationLog.scheduled_at >= today_start, MedicationLog.status == "pending")
        .limit(1)
    )
    log = pending.scalar_one_or_none()
    if log:
        log.status = "confirmed"
        log.confirmed_at = now
        log.confirmed_by = user.id
    else:
        med_r = await db.execute(select(Medication).where(Medication.id == med_id))
        med = med_r.scalar_one_or_none()
        if not med:
            raise HTTPException(404, "NOT_FOUND")
        log = MedicationLog(medication_id=med_id, patient_id=med.patient_id, scheduled_at=now, confirmed_at=now, confirmed_by=user.id, status="confirmed")
        db.add(log)
    await db.commit()
    await emit("medication.confirmed", {"medication_id": str(med_id), "patient_id": str(log.patient_id)})
    return {"ok": True}


@router.post("/medications/{med_id}/confirm")
async def confirm_medication(med_id: uuid.UUID, log_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    log_result = await db.execute(select(MedicationLog).where(MedicationLog.id == log_id, MedicationLog.medication_id == med_id))
    log = log_result.scalar_one_or_none()
    if not log:
        raise HTTPException(404, "NOT_FOUND")
    log.status = "confirmed"
    log.confirmed_at = datetime.now(timezone.utc)
    log.confirmed_by = user.id
    await db.commit()
    await emit("medication.confirmed", {"medication_id": str(med_id), "patient_id": str(log.patient_id)})
    return {"ok": True}


@router.put("/medications/{med_id}/stock")
async def update_stock(med_id: uuid.UUID, body: StockUpdate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(Medication).where(Medication.id == med_id))
    med = result.scalar_one_or_none()
    if not med:
        raise HTTPException(404, "NOT_FOUND")
    med.stock_count = body.stock_count
    await db.commit()
    days_remaining = med.stock_count // med.doses_per_day if med.doses_per_day else 0
    return {"stock_count": med.stock_count, "days_remaining": days_remaining}


@router.post("/medications/{med_id}/photos", response_model=MedicationPhotoOut, status_code=201)
async def add_medication_photo(med_id: uuid.UUID, body: MedicationPhotoCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(Medication).where(Medication.id == med_id))
    if not result.scalar_one_or_none():
        raise HTTPException(404, "NOT_FOUND")
    photo = MedicationPhoto(medication_id=med_id, photo_url=body.photo_url)
    db.add(photo)
    await db.commit()
    await db.refresh(photo)
    return photo


@router.delete("/medication-photos/{photo_id}", status_code=204)
async def delete_medication_photo(photo_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(MedicationPhoto).where(MedicationPhoto.id == photo_id))
    photo = result.scalar_one_or_none()
    if photo:
        await db.delete(photo)
        await db.commit()


@router.get("/patients/{patient_id}/medication-logs", response_model=list[MedicationLogOut])
async def list_logs(patient_id: uuid.UUID, log_date: date | None = None, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    query = select(MedicationLog).where(MedicationLog.patient_id == patient_id)
    if log_date:
        query = query.where(func.date(MedicationLog.scheduled_at) == log_date)
    result = await db.execute(query.order_by(MedicationLog.scheduled_at))
    return result.scalars().all()


@router.post("/patients/{patient_id}/ocr/prescription")
async def ocr_prescription(patient_id: uuid.UUID, image: UploadFile = File(...), db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    from app.services.ocr import extract_text_from_image
    from app.services.llm import parse_prescription_text
    image_bytes = await image.read()
    try:
        raw_text = await extract_text_from_image(image_bytes)
        parsed = await parse_prescription_text(raw_text)
    except RuntimeError as e:
        raise HTTPException(503, str(e))
    except Exception as e:
        msg = str(e)
        if "quota" in msg.lower() or "429" in msg or "resource_exhausted" in msg.lower():
            raise HTTPException(503, "AI_QUOTA_EXCEEDED")
        raise HTTPException(502, "AI_UNAVAILABLE")
    return {**parsed, "raw_text": raw_text}


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
