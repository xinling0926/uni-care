from __future__ import annotations
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import uuid

from app.db.database import get_db
from app.core.deps import get_current_user, require_role
from app.models.patient import PatientMember
from app.models.therapy import TherapyCourse
from app.models.user import User
from app.schemas.therapy import TherapyCourseCreate, TherapyCourseOut, TherapyCourseUpdate

router = APIRouter(tags=["therapy"])


@router.get("/patients/{patient_id}/therapy-courses", response_model=list[TherapyCourseOut])
async def list_therapy_courses(patient_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await _assert_member(patient_id, user.id, db)
    result = await db.execute(
        select(TherapyCourse)
        .where(TherapyCourse.patient_id == patient_id, TherapyCourse.is_active == True)
        .order_by(TherapyCourse.created_at.desc())
    )
    return result.scalars().all()


@router.post("/patients/{patient_id}/therapy-courses", response_model=TherapyCourseOut, status_code=201)
async def create_therapy_course(patient_id: uuid.UUID, body: TherapyCourseCreate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    await _assert_member(patient_id, user.id, db)
    course = TherapyCourse(patient_id=patient_id, **body.model_dump())
    db.add(course)
    await db.commit()
    await db.refresh(course)
    return course


@router.patch("/therapy-courses/{course_id}", response_model=TherapyCourseOut)
async def update_therapy_course(course_id: uuid.UUID, body: TherapyCourseUpdate, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(TherapyCourse).where(TherapyCourse.id == course_id))
    course = result.scalar_one_or_none()
    if not course:
        raise HTTPException(404, "NOT_FOUND")
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(course, k, v)
    await db.commit()
    await db.refresh(course)
    return course


@router.delete("/therapy-courses/{course_id}", status_code=204)
async def delete_therapy_course(course_id: uuid.UUID, db: AsyncSession = Depends(get_db), user: User = Depends(require_role("caregiver"))):
    result = await db.execute(select(TherapyCourse).where(TherapyCourse.id == course_id))
    course = result.scalar_one_or_none()
    if course:
        course.is_active = False
        await db.commit()


async def _assert_member(patient_id: uuid.UUID, user_id: uuid.UUID, db: AsyncSession):
    result = await db.execute(select(PatientMember).where(PatientMember.patient_id == patient_id, PatientMember.user_id == user_id))
    if not result.scalar_one_or_none():
        raise HTTPException(403, "FORBIDDEN")
