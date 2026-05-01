from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger
from sqlalchemy import select
from datetime import datetime, timedelta, date
from app.db.database import AsyncSessionLocal
from app.models.medical import Medication, MedicationLog
from app.models.echo import Encouragement
from app.models.alert import Alert
from app.models.patient import PatientMember
from app.models.nutrient import NutrientDailyTotal
from app.models.ocr import OcrUsage
from app.models.user import User
from app.services.push import send_push

scheduler = AsyncIOScheduler()


async def check_medication_reminders():
    now = datetime.utcnow()
    window_end = now + timedelta(minutes=1)
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(MedicationLog, Medication, User)
            .join(Medication, MedicationLog.medication_id == Medication.id)
            .join(PatientMember, MedicationLog.patient_id == PatientMember.patient_id)
            .join(User, PatientMember.user_id == User.id)
            .where(MedicationLog.scheduled_at.between(now, window_end), MedicationLog.status == "pending")
        )
        for log, med, user in result.all():
            if user.push_subscription:
                send_push(user.push_subscription, "💊 服藥提醒", f"該服 {med.name}（{med.dosage_desc or ''}）了", f"med_{med.id}_{date.today()}", "/medications")


async def check_missed_medications():
    cutoff = datetime.utcnow() - timedelta(minutes=30)
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(MedicationLog, Medication, User)
            .join(Medication, MedicationLog.medication_id == Medication.id)
            .join(PatientMember, MedicationLog.patient_id == PatientMember.patient_id)
            .join(User, PatientMember.user_id == User.id)
            .where(MedicationLog.scheduled_at <= cutoff, MedicationLog.status == "pending", User.role == "caregiver")
        )
        for log, med, user in result.all():
            if user.push_subscription:
                send_push(user.push_subscription, "💊 補充提醒", f"{med.name} 尚未確認服藥", f"med_missed_{log.id}", "/medications")


async def check_refill_needed():
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Medication, User)
            .join(PatientMember, Medication.patient_id == PatientMember.patient_id)
            .join(User, PatientMember.user_id == User.id)
            .where(Medication.is_active == True, User.role == "caregiver"))
        for med, user in result.all():
            days = med.stock_count // med.doses_per_day if med.doses_per_day else 0
            if days <= med.alert_days_before and user.push_subscription:
                send_push(user.push_subscription, "📦 補藥提醒", f"{med.name} 剩餘約 {days} 天份量", f"refill_{med.id}", "/medications")


async def send_daily_encouragements():
    today = date.today()
    async with AsyncSessionLocal() as db:
        result = await db.execute(
            select(Encouragement, User)
            .join(PatientMember, Encouragement.patient_id == PatientMember.patient_id)
            .join(User, PatientMember.user_id == User.id)
            .where(Encouragement.scheduled_date == today, Encouragement.sent_at == None, User.role == "patient")
        )
        for enc, user in result.all():
            if user.push_subscription:
                send_push(user.push_subscription, "💛 今日鼓勵", enc.message, f"encourage_{enc.patient_id}_{today}", "/")
            enc.sent_at = datetime.utcnow()
        await db.commit()


async def check_milestones():
    today = date.today()
    seven_days_ago = today - timedelta(days=6)
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(NutrientDailyTotal).where(NutrientDailyTotal.date >= seven_days_ago))
        # Simple milestone: get unique patients with 7 records in last 7 days
        from sqlalchemy import func, distinct
        count_result = await db.execute(
            select(NutrientDailyTotal.patient_id, func.count(distinct(NutrientDailyTotal.date)).label("cnt"))
            .where(NutrientDailyTotal.date >= seven_days_ago)
            .group_by(NutrientDailyTotal.patient_id)
            .having(func.count(distinct(NutrientDailyTotal.date)) >= 7)
        )
        for patient_id, _ in count_result.all():
            existing = await db.execute(select(Alert).where(Alert.patient_id == patient_id, Alert.type == "milestone", Alert.triggered_at >= datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)))
            if not existing.scalar_one_or_none():
                alert = Alert(patient_id=patient_id, type="milestone", severity="medium", message="🎉 連續 7 天飲食達標！")
                db.add(alert)
                members_result = await db.execute(select(User).join(PatientMember, User.id == PatientMember.user_id).where(PatientMember.patient_id == patient_id))
                for user in members_result.scalars().all():
                    if user.push_subscription:
                        send_push(user.push_subscription, "🎉 里程碑達成", "連續 7 天飲食達標！", f"milestone_{patient_id}", "/dashboard")
        await db.commit()


async def reset_ocr_usage():
    async with AsyncSessionLocal() as db:
        await db.execute(OcrUsage.__table__.update().values(is_blocked=False))
        await db.commit()


async def generate_daily_medication_logs():
    from datetime import time as time_type
    today = date.today()
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Medication).where(Medication.is_active == True))
        medications = result.scalars().all()
        for med in medications:
            for t in (med.schedule_times or []):
                try:
                    parsed_time = time_type.fromisoformat(str(t))
                except (ValueError, TypeError):
                    continue  # skip labels like "飯前", "早上" that aren't clock times
                scheduled_at = datetime.combine(today, parsed_time)
                existing = await db.execute(
                    select(MedicationLog).where(
                        MedicationLog.medication_id == med.id,
                        MedicationLog.scheduled_at == scheduled_at,
                    )
                )
                if not existing.scalar_one_or_none():
                    db.add(MedicationLog(
                        medication_id=med.id,
                        patient_id=med.patient_id,
                        scheduled_at=scheduled_at,
                        status="pending",
                    ))
        await db.commit()


def setup_scheduler():
    scheduler.add_job(generate_daily_medication_logs, CronTrigger(hour=0, minute=0))
    scheduler.add_job(check_medication_reminders, CronTrigger(minute="*"))
    scheduler.add_job(check_missed_medications, CronTrigger(minute="*"))
    scheduler.add_job(check_refill_needed, CronTrigger(hour=9, minute=0))
    scheduler.add_job(send_daily_encouragements, CronTrigger(hour=8, minute=0))
    scheduler.add_job(check_milestones, CronTrigger(hour=22, minute=0))
    scheduler.add_job(reset_ocr_usage, CronTrigger(day=1, hour=0, minute=0))
    scheduler.start()
