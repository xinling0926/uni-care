from __future__ import annotations
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import datetime, timezone, date
import uuid

from app.db.database import get_db
from app.db.redis import get_redis, budget_key
from app.core.deps import get_current_user, require_role
from app.models.patient import PatientMember
from app.models.food import FoodRecord, FoodRecordItem
from app.models.nutrient import NutrientDailyTotal
from app.models.patient import Patient
from app.models.ocr import OcrUsage
from app.models.user import User
from app.schemas.food import ParseRequest, ParseResponse, FoodRecordCreate, FoodRecordUpdate, FoodRecordOut, BudgetOut
from app.services.llm import parse_food_text, parse_ocr_text
from app.services.ocr import extract_text_from_image
from app.workers.events import emit
from app.core.config import get_settings

settings = get_settings()
router = APIRouter(tags=["food"])


@router.post("/patients/{patient_id}/food-records/parse", response_model=ParseResponse)
async def parse_food(patient_id: uuid.UUID, body: ParseRequest, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    try:
        result = await parse_food_text(body.raw_input)
    except Exception as e:
        msg = str(e)
        import logging
        key_tail = settings.gemini_api_key[-5:] if settings.gemini_api_key else "N/A"
        logging.getLogger("uvicorn.error").error(f"[LLM ERROR] key=...{key_tail} {type(e).__name__}: {msg[:200]}")
        if "quota" in msg.lower() or "429" in msg or "resource_exhausted" in msg.lower():
            raise HTTPException(status_code=503, detail="AI_QUOTA_EXCEEDED")
        raise HTTPException(status_code=502, detail="AI_UNAVAILABLE")
    return ParseResponse(**result)


@router.post("/patients/{patient_id}/food-records", response_model=FoodRecordOut, status_code=201)
async def create_food_record(patient_id: uuid.UUID, body: FoodRecordCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    n = body.nutrients
    recorded_at = body.recorded_at.replace(tzinfo=None) if body.recorded_at else None
    record = FoodRecord(
        patient_id=patient_id,
        recorded_by=user.id,
        meal_type=body.meal_type,
        source=body.source,
        raw_input=body.raw_input,
        is_confirmed=True,
        **({"recorded_at": recorded_at} if recorded_at else {}),
        **{k: v for k, v in n.model_dump().items() if v is not None},
    )
    db.add(record)
    await db.flush()
    for item in body.items:
        db.add(FoodRecordItem(food_record_id=record.id, **item.model_dump()))
    await db.commit()
    await db.refresh(record)
    record_date = (recorded_at or record.recorded_at).date().isoformat()
    await emit("food.recorded", {"patient_id": str(patient_id), "record_id": str(record.id), "nutrients": n.model_dump(), "record_date": record_date})
    return record


@router.get("/patients/{patient_id}/food-records", response_model=list[FoodRecordOut])
async def list_food_records(patient_id: uuid.UUID, date: date | None = None, meal_type: str | None = None, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    query = select(FoodRecord).where(FoodRecord.patient_id == patient_id, FoodRecord.is_confirmed == True)
    if date:
        query = query.where(func.date(FoodRecord.recorded_at) == date)
    if meal_type:
        query = query.where(FoodRecord.meal_type == meal_type)
    result = await db.execute(query.order_by(FoodRecord.recorded_at.desc()))
    return result.scalars().all()


@router.put("/food-records/{record_id}", response_model=FoodRecordOut)
async def update_food_record(record_id: uuid.UUID, body: FoodRecordUpdate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(FoodRecord).where(FoodRecord.id == record_id))
    record = result.scalar_one_or_none()
    if not record:
        raise HTTPException(404, "NOT_FOUND")
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(record, k, v)
    await db.commit()
    await db.refresh(record)
    return record


@router.delete("/food-records/{record_id}", status_code=204)
async def delete_food_record(record_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(FoodRecord).where(FoodRecord.id == record_id))
    record = result.scalar_one_or_none()
    if record:
        await db.delete(record)
        await db.commit()


@router.post("/patients/{patient_id}/ocr/nutrition-label")
async def ocr_nutrition_label(patient_id: uuid.UUID, image: UploadFile = File(...), db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    year_month = datetime.now(timezone.utc).strftime("%Y-%m")
    result = await db.execute(select(OcrUsage).where(OcrUsage.year_month == year_month))
    usage = result.scalar_one_or_none()
    if not usage:
        usage = OcrUsage(year_month=year_month)
        db.add(usage)
        await db.flush()

    if usage.is_blocked:
        raise HTTPException(429, "OCR_LIMIT_EXCEEDED")

    image_bytes = await image.read()
    raw_text = await extract_text_from_image(image_bytes)
    try:
        parsed = await parse_ocr_text(raw_text)
    except Exception as e:
        msg = str(e)
        import logging
        key_tail = settings.gemini_api_key[-5:] if settings.gemini_api_key else "N/A"
        logging.getLogger("uvicorn.error").error(f"[OCR LLM ERROR] key=...{key_tail} {type(e).__name__}: {msg[:200]}")
        if "quota" in msg.lower() or "429" in msg or "resource_exhausted" in msg.lower():
            raise HTTPException(status_code=503, detail="AI_QUOTA_EXCEEDED")
        raise HTTPException(status_code=502, detail="AI_UNAVAILABLE")

    usage.usage_count += 1
    if usage.usage_count >= settings.ocr_monthly_limit:
        usage.is_blocked = True
    if usage.usage_count == settings.ocr_warning_threshold:
        await emit("ocr.limit.warning", {"usage_count": usage.usage_count})
    await db.commit()

    return {**parsed, "raw_text": raw_text}


@router.get("/ocr/usage")
async def get_ocr_usage(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    year_month = datetime.now(timezone.utc).strftime("%Y-%m")
    result = await db.execute(select(OcrUsage).where(OcrUsage.year_month == year_month))
    usage = result.scalar_one_or_none()
    count = usage.usage_count if usage else 0
    blocked = usage.is_blocked if usage else False
    return {"year_month": year_month, "usage_count": count, "is_blocked": blocked, "remaining": max(0, settings.ocr_monthly_limit - count)}


@router.get("/patients/{patient_id}/budget/today", response_model=BudgetOut)
async def get_budget_today(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await _get_budget(patient_id, date.today(), db)


@router.get("/patients/{patient_id}/budget/{budget_date}", response_model=BudgetOut)
async def get_budget_date(patient_id: uuid.UUID, budget_date: date, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    return await _get_budget(patient_id, budget_date, db)


async def _get_budget(patient_id: uuid.UUID, d: date, db: AsyncSession) -> BudgetOut:
    p_result = await db.execute(select(Patient).where(Patient.id == patient_id))
    patient = p_result.scalar_one_or_none()
    if not patient:
        raise HTTPException(404, "NOT_FOUND")

    t_result = await db.execute(select(NutrientDailyTotal).where(NutrientDailyTotal.patient_id == patient_id, NutrientDailyTotal.date == d))
    total = t_result.scalar_one_or_none()

    def remaining(limit, consumed):
        return round(limit - float(consumed or 0), 1) if limit else None

    def pct(limit, consumed):
        return round(float(consumed or 0) / limit * 100, 1) if limit else None

    consumed = total or NutrientDailyTotal(sodium_mg=0, potassium_mg=0, phosphorus_mg=0, water_ml=0, calories_kcal=0, protein_g=0, fat_g=0, carbs_g=0)
    return BudgetOut(
        date=str(d),
        sodium_remaining=remaining(patient.daily_sodium_mg, consumed.sodium_mg),
        potassium_remaining=remaining(patient.daily_potassium_mg, consumed.potassium_mg),
        phosphorus_remaining=remaining(patient.daily_phosphorus_mg, consumed.phosphorus_mg),
        water_remaining=remaining(patient.daily_water_ml, consumed.water_ml),
        calories_remaining=remaining(patient.daily_calories_kcal, consumed.calories_kcal),
        sodium_consumed=round(float(consumed.sodium_mg or 0), 1),
        potassium_consumed=round(float(consumed.potassium_mg or 0), 1),
        phosphorus_consumed=round(float(consumed.phosphorus_mg or 0), 1),
        water_consumed=round(float(consumed.water_ml or 0), 1),
        calories_consumed=round(float(consumed.calories_kcal or 0), 1),
        protein_consumed=round(float(consumed.protein_g or 0), 1),
        fat_consumed=round(float(consumed.fat_g or 0), 1),
        carbs_consumed=round(float(consumed.carbs_g or 0), 1),
        percentages={
            "sodium": pct(patient.daily_sodium_mg, consumed.sodium_mg),
            "potassium": pct(patient.daily_potassium_mg, consumed.potassium_mg),
            "phosphorus": pct(patient.daily_phosphorus_mg, consumed.phosphorus_mg),
            "water": pct(patient.daily_water_ml, consumed.water_ml),
            "calories": pct(patient.daily_calories_kcal, consumed.calories_kcal),
        },
    )


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
