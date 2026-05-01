from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from app.db.database import AsyncSessionLocal
from app.models.nutrient import NutrientDailyTotal
from app.models.patient import Patient
from app.models.alert import Alert
from app.models.user import User
from app.models.patient import PatientMember
from app.services.push import send_push
from app.workers.events import on, emit
from datetime import date, datetime, timezone


@on("food.recorded")
async def handle_food_recorded(payload: dict):
    patient_id = payload["patient_id"]
    nutrients = payload["nutrients"]
    today = date.fromisoformat(payload["record_date"]) if payload.get("record_date") else date.today()

    async with AsyncSessionLocal() as db:
        NUTRIENT_KEYS = ("calories_kcal", "sodium_mg", "potassium_mg", "phosphorus_mg", "water_ml", "protein_g", "fat_g", "carbs_g")
        stmt = pg_insert(NutrientDailyTotal).values(
            patient_id=patient_id, date=today,
            **{k: float(v or 0) for k, v in nutrients.items() if v is not None and k in NUTRIENT_KEYS}
        ).on_conflict_do_update(
            index_elements=["patient_id", "date"],
            set_={k: NutrientDailyTotal.__table__.c[k] + float(v or 0)
                  for k, v in nutrients.items() if v is not None and k in NUTRIENT_KEYS}
        )
        await db.execute(stmt)

        p_result = await db.execute(select(Patient).where(Patient.id == patient_id))
        patient = p_result.scalar_one_or_none()
        t_result = await db.execute(select(NutrientDailyTotal).where(
            NutrientDailyTotal.patient_id == patient_id, NutrientDailyTotal.date == today))
        total = t_result.scalar_one_or_none()
        await db.commit()

    if not patient or not total:
        return

    checks = [
        ("sodium", patient.daily_sodium_mg, float(total.sodium_mg or 0)),
        ("potassium", patient.daily_potassium_mg, float(total.potassium_mg or 0)),
        ("phosphorus", patient.daily_phosphorus_mg, float(total.phosphorus_mg or 0)),
        ("water", patient.daily_water_ml, float(total.water_ml or 0)),
        ("calories", patient.daily_calories_kcal, float(total.calories_kcal or 0)),
    ]
    for name, limit, consumed in checks:
        if not limit:
            continue
        pct = consumed / limit * 100
        if pct >= 100:
            await emit("budget.exceeded", {"patient_id": patient_id, "nutrient": name, "pct": pct, "level": "exceeded"})
        elif pct >= 80:
            await emit("budget.exceeded", {"patient_id": patient_id, "nutrient": name, "pct": pct, "level": "warning"})


@on("budget.exceeded")
async def handle_budget_exceeded(payload: dict):
    patient_id = payload["patient_id"]
    nutrient = payload["nutrient"]
    pct = payload["pct"]
    level = payload["level"]

    severity = "high" if level == "exceeded" else "medium"
    title = f"{'🔴' if level == 'exceeded' else '⚠️'} {nutrient.upper()} {'超標' if level == 'exceeded' else '達80%'}"
    body = f"今日 {nutrient} 攝取已達 {pct:.0f}%"

    async with AsyncSessionLocal() as db:
        alert = Alert(patient_id=patient_id, type=f"nutrient_{level}", severity=severity, message=body, metadata={"nutrient": nutrient, "pct": pct})
        db.add(alert)

        query = select(User).join(PatientMember, User.id == PatientMember.user_id).where(PatientMember.patient_id == patient_id)
        if level == "exceeded":
            pass  # all members
        else:
            query = query.where(User.role == "caregiver")
        result = await db.execute(query)
        users = result.scalars().all()
        await db.commit()

    for u in users:
        if u.push_subscription:
            send_push(u.push_subscription, title, body, f"nutrient_{level}_{patient_id}", "/dashboard")
