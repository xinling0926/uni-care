from pydantic import BaseModel, field_validator
from typing import Optional
import uuid


class FamilyMemberOut(BaseModel):
    id: uuid.UUID
    role: str
    display_name: str
    avatar_emoji: str
    patient_id: Optional[uuid.UUID] = None
    user_id: Optional[uuid.UUID] = None

    class Config:
        from_attributes = True


class FamilyOut(BaseModel):
    id: uuid.UUID
    name: str
    qr_token: uuid.UUID
    members: list[FamilyMemberOut] = []

    class Config:
        from_attributes = True


class FamilyCreate(BaseModel):
    name: str
    pin: str

    @field_validator("pin")
    @classmethod
    def pin_valid(cls, v: str) -> str:
        if not v.isdigit() or len(v) < 4 or len(v) > 8:
            raise ValueError("PIN 必須為 4-8 位數字")
        if len(set(v)) == 1 or v in ("1234", "12345", "123456", "0000", "1111", "2222"):
            raise ValueError("PIN 太簡單，請換一組")
        return v


class FamilyMemberCreate(BaseModel):
    role: str
    display_name: str
    avatar_emoji: str = "👤"
    patient_id: Optional[uuid.UUID] = None
    user_id: Optional[uuid.UUID] = None


class PinVerifyRequest(BaseModel):
    member_id: uuid.UUID
    pin: str


class PinVerifyResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    patient_id: Optional[uuid.UUID]
    family_id: uuid.UUID
    member: FamilyMemberOut
    family_name: str


class UpdateMemberRequest(BaseModel):
    display_name: str


class ChangePinRequest(BaseModel):
    new_pin: str

    @field_validator("new_pin")
    @classmethod
    def pin_valid(cls, v: str) -> str:
        if not v.isdigit() or len(v) < 4 or len(v) > 8:
            raise ValueError("PIN 必須為 4-8 位數字")
        if len(set(v)) == 1 or v in ("1234", "12345", "123456", "0000", "1111", "2222"):
            raise ValueError("PIN 太簡單，請換一組")
        return v
