from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from datetime import datetime, timedelta
import uuid

from app.db.database import get_db
from app.models.family import Family, FamilyMember
from app.models.user import User
from app.core.security import hash_password, verify_password, create_access_token
from app.core.deps import get_current_user
from app.schemas.family import (
    FamilyCreate, FamilyOut, FamilyMemberOut,
    FamilyMemberCreate, PinVerifyRequest, PinVerifyResponse, ChangePinRequest, UpdateMemberRequest,
)

router = APIRouter(tags=["family"])

PIN_MAX_ATTEMPTS = 5
PIN_LOCK_MINUTES = 15


# ── Public: 掃碼後取得成員列表 ──────────────────────────────────────

@router.get("/qr/{qr_token}/members", response_model=list[FamilyMemberOut])
async def get_members_by_qr(qr_token: uuid.UUID, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Family).where(Family.qr_token == qr_token))
    family = result.scalar_one_or_none()
    if not family:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    members = await db.execute(select(FamilyMember).where(FamilyMember.family_id == family.id))
    return members.scalars().all()


# ── Public: 驗證 PIN，回傳 access token ────────────────────────────

@router.post("/qr/{qr_token}/verify", response_model=PinVerifyResponse)
async def verify_pin(qr_token: uuid.UUID, body: PinVerifyRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Family).where(Family.qr_token == qr_token))
    family = result.scalar_one_or_none()
    if not family:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    # 檢查鎖定狀態
    if family.pin_locked_until and datetime.utcnow() < family.pin_locked_until:
        remaining = int((family.pin_locked_until - datetime.utcnow()).total_seconds() / 60) + 1
        raise HTTPException(status_code=429, detail=f"PIN_LOCKED:{remaining}")

    # 取得成員
    m_result = await db.execute(
        select(FamilyMember).where(
            FamilyMember.id == body.member_id,
            FamilyMember.family_id == family.id,
        )
    )
    member = m_result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=404, detail="MEMBER_NOT_FOUND")

    # 驗證 PIN
    if not verify_password(body.pin, family.pin_hash):
        family.pin_failed_attempts += 1
        if family.pin_failed_attempts >= PIN_MAX_ATTEMPTS:
            family.pin_locked_until = datetime.utcnow() + timedelta(minutes=PIN_LOCK_MINUTES)
            family.pin_failed_attempts = 0
        await db.commit()
        raise HTTPException(status_code=401, detail="WRONG_PIN")

    # 成功：重置錯誤計數
    family.pin_failed_attempts = 0
    family.pin_locked_until = None
    await db.commit()

    # 此 QR code 所代表的被照顧者（family.patient_id）
    patient_id = family.patient_id

    # 有 user_id 的成員用 user_id 簽發 token，否則用 patient_id
    if member.user_id:
        token = create_access_token(str(member.user_id))
    else:
        token = create_access_token(str(patient_id) if patient_id else str(member.id))

    return PinVerifyResponse(
        access_token=token,
        patient_id=patient_id,
        family_id=family.id,
        member=FamilyMemberOut.model_validate(member),
        family_name=family.name,
    )


# ── 需要登入：管理家庭 ─────────────────────────────────────────────

@router.post("/families", response_model=FamilyOut, status_code=201)
async def create_family(body: FamilyCreate, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    # 一個 user 只能建一個家庭
    existing = await db.execute(select(Family).where(Family.admin_user_id == user.id))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=409, detail="FAMILY_EXISTS")

    family = Family(
        name=body.name,
        pin_hash=hash_password(body.pin),
        admin_user_id=user.id,
    )
    db.add(family)
    await db.flush()

    # 將自己加為 admin 成員
    me = FamilyMember(
        family_id=family.id,
        role="admin",
        display_name=user.display_name,
        avatar_emoji="👑",
        user_id=user.id,
    )
    db.add(me)
    await db.commit()
    await db.refresh(family)

    members = await db.execute(select(FamilyMember).where(FamilyMember.family_id == family.id))
    return FamilyOut(
        id=family.id,
        name=family.name,
        qr_token=family.qr_token,
        members=[FamilyMemberOut.model_validate(m) for m in members.scalars().all()],
    )


@router.get("/families/mine", response_model=FamilyOut)
async def get_my_family(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    result = await db.execute(select(Family).where(Family.admin_user_id == user.id))
    family = result.scalar_one_or_none()
    if not family:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    members = await db.execute(select(FamilyMember).where(FamilyMember.family_id == family.id))
    return FamilyOut(
        id=family.id,
        name=family.name,
        qr_token=family.qr_token,
        members=[FamilyMemberOut.model_validate(m) for m in members.scalars().all()],
    )


@router.get("/families/{family_id}/members", response_model=list[FamilyMemberOut])
async def list_members(
    family_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Family).where(Family.id == family_id, Family.admin_user_id == user.id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="FORBIDDEN")

    members = await db.execute(select(FamilyMember).where(FamilyMember.family_id == family_id))
    return members.scalars().all()


@router.post("/families/{family_id}/members", response_model=FamilyMemberOut, status_code=201)
async def add_member(
    family_id: uuid.UUID,
    body: FamilyMemberCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Family).where(Family.id == family_id, Family.admin_user_id == user.id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="FORBIDDEN")

    member = FamilyMember(family_id=family_id, **body.model_dump())
    db.add(member)
    await db.commit()
    await db.refresh(member)
    return FamilyMemberOut.model_validate(member)


@router.patch("/families/{family_id}/members/{member_id}", response_model=FamilyMemberOut)
async def update_member(
    family_id: uuid.UUID,
    member_id: uuid.UUID,
    body: UpdateMemberRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    fam_result = await db.execute(select(Family).where(Family.id == family_id))
    family = fam_result.scalar_one_or_none()
    if not family:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    m_result = await db.execute(select(FamilyMember).where(FamilyMember.id == member_id, FamilyMember.family_id == family_id))
    member = m_result.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=404, detail="NOT_FOUND")

    is_admin = family.admin_user_id == user.id
    is_own = member.user_id == user.id
    if not is_admin and not is_own:
        raise HTTPException(status_code=403, detail="FORBIDDEN")

    member.display_name = body.display_name
    await db.commit()
    await db.refresh(member)
    return FamilyMemberOut.model_validate(member)


@router.delete("/families/{family_id}/members/{member_id}", status_code=204)
async def remove_member(
    family_id: uuid.UUID,
    member_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Family).where(Family.id == family_id, Family.admin_user_id == user.id))
    if not result.scalar_one_or_none():
        raise HTTPException(status_code=403, detail="FORBIDDEN")

    m = await db.execute(select(FamilyMember).where(FamilyMember.id == member_id, FamilyMember.family_id == family_id))
    member = m.scalar_one_or_none()
    if not member:
        raise HTTPException(status_code=404, detail="NOT_FOUND")
    if member.role == "admin":
        raise HTTPException(status_code=400, detail="CANNOT_REMOVE_ADMIN")

    await db.delete(member)
    await db.commit()


@router.post("/families/{family_id}/regenerate-qr", response_model=FamilyOut)
async def regenerate_qr(
    family_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Family).where(Family.id == family_id, Family.admin_user_id == user.id))
    family = result.scalar_one_or_none()
    if not family:
        raise HTTPException(status_code=403, detail="FORBIDDEN")

    family.qr_token = uuid.uuid4()
    await db.commit()
    await db.refresh(family)

    members = await db.execute(select(FamilyMember).where(FamilyMember.family_id == family.id))
    return FamilyOut(
        id=family.id,
        name=family.name,
        qr_token=family.qr_token,
        members=[FamilyMemberOut.model_validate(m) for m in members.scalars().all()],
    )


@router.put("/families/{family_id}/pin", status_code=204)
async def change_pin(
    family_id: uuid.UUID,
    body: ChangePinRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Family).where(Family.id == family_id, Family.admin_user_id == user.id))
    family = result.scalar_one_or_none()
    if not family:
        raise HTTPException(status_code=403, detail="FORBIDDEN")

    family.pin_hash = hash_password(body.new_pin)
    family.pin_failed_attempts = 0
    family.pin_locked_until = None
    await db.commit()
