from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from datetime import date
import time
import uuid

from app.db.database import get_db
from app.core.deps import get_current_user
from app.models.patient import Patient, PatientMember
from app.models.nutrient import NutrientDailyTotal
from app.models.food import FoodRecord
from app.models.user import User
from app.services.llm import translate_budget, generate_daily_summary

router = APIRouter(tags=["insights"])

_insights_cache: dict[str, tuple[dict, float]] = {}
_CACHE_TTL = 1800  # 30 分鐘


@router.get("/patients/{patient_id}/insights/today")
async def get_insights_today(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    p = await db.get(Patient, patient_id)
    if not p:
        raise HTTPException(404, "NOT_FOUND")

    today = date.today()
    t_result = await db.execute(select(NutrientDailyTotal).where(NutrientDailyTotal.patient_id == patient_id, NutrientDailyTotal.date == today))
    total = t_result.scalar_one_or_none()

    def rem(limit, consumed):
        return round(limit - float(consumed or 0), 1) if limit else None

    remaining = {
        "sodium_mg": rem(p.daily_sodium_mg, total.sodium_mg if total else 0),
        "potassium_mg": rem(p.daily_potassium_mg, total.potassium_mg if total else 0),
        "phosphorus_mg": rem(p.daily_phosphorus_mg, total.phosphorus_mg if total else 0),
        "water_ml": rem(p.daily_water_ml, total.water_ml if total else 0),
    }
    filtered = {k: v for k, v in remaining.items() if v is not None}
    if not filtered:
        return {"tips": []}

    cache_key = f"{patient_id}:{today}"
    cached = _insights_cache.get(cache_key)
    if cached and time.time() < cached[1]:
        return cached[0]

    tips = await translate_budget(filtered)
    _insights_cache[cache_key] = (tips, time.time() + _CACHE_TTL)
    return tips


@router.get("/patients/{patient_id}/insights/daily-summary")
async def get_daily_summary(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    today = date.today()
    result = await db.execute(
        select(FoodRecord).where(FoodRecord.patient_id == patient_id, func.date(FoodRecord.recorded_at) == today, FoodRecord.is_confirmed == True)
    )
    records = result.scalars().all()
    if not records:
        return {"summary_text": "今日尚無飲食紀錄。", "date": str(today)}
    records_text = "\n".join(f"{r.meal_type}: 鈉{r.sodium_mg}mg 水{r.water_ml}ml 熱量{r.calories_kcal}kcal" for r in records)
    summary = await generate_daily_summary(records_text)
    return {"summary_text": summary, "date": str(today)}


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
