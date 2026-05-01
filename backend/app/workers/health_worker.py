from sqlalchemy import select
from app.db.database import AsyncSessionLocal
from app.models.health import HealthRecord
from app.models.patient import Patient, PatientMember
from app.models.alert import Alert
from app.models.user import User
from app.services.push import send_push
from app.workers.events import on
from datetime import date, timedelta


@on("health.recorded")
async def handle_health_recorded(payload: dict):
    patient_id = payload["patient_id"]
    record_id = payload["record_id"]

    async with AsyncSessionLocal() as db:
        r_result = await db.execute(select(HealthRecord).where(HealthRecord.id == record_id))
        record = r_result.scalar_one_or_none()
        p_result = await db.execute(select(Patient).where(Patient.id == patient_id))
        patient = p_result.scalar_one_or_none()
        if not record or not patient:
            return

        alerts = []

        # Blood pressure check
        if record.systolic_bp and record.systolic_bp > patient.bp_systolic_max:
            alerts.append(("health_abnormal", "high", f"🔴 血壓異常：收縮壓 {record.systolic_bp} mmHg 超過設定上限 {patient.bp_systolic_max}"))
        if record.diastolic_bp and record.diastolic_bp > patient.bp_diastolic_max:
            alerts.append(("health_abnormal", "high", f"🔴 血壓異常：舒張壓 {record.diastolic_bp} mmHg 超過設定上限 {patient.bp_diastolic_max}"))

        # Weight check (compare to yesterday)
        if record.weight_kg:
            yesterday = record.date - timedelta(days=1)
            y_result = await db.execute(select(HealthRecord).where(HealthRecord.patient_id == patient_id, HealthRecord.date == yesterday))
            yesterday_record = y_result.scalar_one_or_none()
            if yesterday_record and yesterday_record.weight_kg:
                diff = float(record.weight_kg) - float(yesterday_record.weight_kg)
                if diff >= float(patient.weight_alert_kg):
                    alerts.append(("health_abnormal", "high", f"🔴 體重異常：今日增加 {diff:.1f} kg，請注意水腫風險"))

        if not alerts:
            return

        members_result = await db.execute(
            select(User).join(PatientMember, User.id == PatientMember.user_id).where(PatientMember.patient_id == patient_id)
        )
        users = members_result.scalars().all()

        for alert_type, severity, message in alerts:
            alert = Alert(patient_id=patient_id, type=alert_type, severity=severity, message=message)
            db.add(alert)
        await db.commit()

    for u in users:
        if u.push_subscription:
            for _, _, message in alerts:
                send_push(u.push_subscription, "健康警示", message, f"health_{patient_id}_{record.date}", "/health")
