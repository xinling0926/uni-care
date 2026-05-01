from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.database import get_db
from app.core.deps import get_current_user
from app.core.security import hash_password
from app.models.patient import Patient, PatientMember
from app.models.family import Family, FamilyMember
from app.models.user import User
from app.schemas.patient import PatientOut, PatientCreate, PatientUpdate, MemberOut, AddMemberRequest
import uuid

router = APIRouter(prefix="/patients", tags=["patients"])


def _build_patient_out(patient: Patient, qr_token=None, family_id=None) -> PatientOut:
    return PatientOut(
        id=patient.id,
        display_name=patient.display_name,
        birth_year=patient.birth_year,
        qr_token=qr_token,
        family_id=family_id,
        daily_sodium_mg=patient.daily_sodium_mg,
        daily_potassium_mg=patient.daily_potassium_mg,
        daily_phosphorus_mg=patient.daily_phosphorus_mg,
        daily_water_ml=patient.daily_water_ml,
        daily_calories_kcal=patient.daily_calories_kcal,
        bp_systolic_max=patient.bp_systolic_max,
        bp_diastolic_max=patient.bp_diastolic_max,
        weight_alert_kg=patient.weight_alert_kg,
        food_restrictions=patient.food_restrictions,
    )


@router.post("", response_model=PatientOut, status_code=201)
async def create_patient(body: PatientCreate, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    patient = Patient(
        display_name=body.display_name,
        birth_year=body.birth_year,
        primary_caregiver_id=user.id,
    )
    db.add(patient)
    await db.flush()

    family = Family(
        name=f"{body.display_name}的照護群組",
        pin_hash=hash_password(body.pin),
        admin_user_id=user.id,
        patient_id=patient.id,
    )
    db.add(family)
    await db.flush()

    db.add(PatientMember(patient_id=patient.id, user_id=user.id))
    db.add(FamilyMember(family_id=family.id, role="admin", display_name=user.display_name, user_id=user.id))
    db.add(FamilyMember(family_id=family.id, role="patient", display_name=body.display_name, patient_id=patient.id))

    await db.commit()
    await db.refresh(patient)
    await db.refresh(family)

    return _build_patient_out(patient, family.qr_token, family.id)


@router.get("/mine", response_model=list[PatientOut])
async def get_my_patients(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(
        select(Patient).join(PatientMember, PatientMember.patient_id == Patient.id)
        .where(PatientMember.user_id == user.id)
        .order_by(Patient.created_at)
    )
    patients = result.scalars().all()

    if not patients:
        return []

    patient_ids = [p.id for p in patients]
    fam_result = await db.execute(select(Family).where(Family.patient_id.in_(patient_ids)))
    fam_map = {f.patient_id: f for f in fam_result.scalars().all()}

    return [_build_patient_out(p, fam_map[p.id].qr_token if p.id in fam_map else None,
                               fam_map[p.id].id if p.id in fam_map else None) for p in patients]


@router.get("/{patient_id}", response_model=PatientOut)
async def get_patient(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    patient = await _get_patient_or_404(patient_id, db)
    await _assert_member(patient_id, user.id, db)

    fam_result = await db.execute(select(Family).where(Family.patient_id == patient_id))
    family = fam_result.scalar_one_or_none()

    return _build_patient_out(patient, family.qr_token if family else None, family.id if family else None)


@router.put("/{patient_id}", response_model=PatientOut)
async def update_patient(patient_id: uuid.UUID, body: PatientUpdate, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    patient = await _get_patient_or_404(patient_id, db)
    await _assert_member(patient_id, user.id, db)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(patient, field, value)
    await db.commit()
    await db.refresh(patient)

    fam_result = await db.execute(select(Family).where(Family.patient_id == patient_id))
    family = fam_result.scalar_one_or_none()

    return _build_patient_out(patient, family.qr_token if family else None, family.id if family else None)


@router.get("/{patient_id}/members", response_model=list[MemberOut])
async def list_members(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    result = await db.execute(
        select(PatientMember, User).join(User, PatientMember.user_id == User.id)
        .where(PatientMember.patient_id == patient_id)
    )
    return [
        MemberOut(user_id=m.user_id, display_name=u.display_name, relation=m.relation, is_secondary_contact=m.is_secondary_contact)
        for m, u in result.all()
    ]


@router.post("/{patient_id}/members", status_code=201)
async def add_member(patient_id: uuid.UUID, body: AddMemberRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    member = PatientMember(patient_id=patient_id, **body.model_dump())
    db.add(member)
    await db.commit()
    return {"ok": True}


@router.delete("/{patient_id}/members/{user_id}", status_code=204)
async def remove_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    member = result.scalar_one_or_none()
    if member:
        await db.delete(member)
        await db.commit()


async def _get_patient_or_404(patient_id: uuid.UUID, db: AsyncSession) -> Patient:
    result = await db.execute(select(Patient).where(Patient.id == patient_id))
    patient = result.scalar_one_or_none()
    if not patient:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    return patient


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="FORBIDDEN")
