from pydantic import BaseModel
from typing import Optional
import uuid


class PatientCreate(BaseModel):
    display_name: str
    birth_year: Optional[int] = None
    pin: str  # PIN for QR/family login (4-8 digits)


class PatientOut(BaseModel):
    id: uuid.UUID
    display_name: str
    birth_year: Optional[int]
    qr_token: Optional[uuid.UUID] = None
    family_id: Optional[uuid.UUID] = None
    daily_sodium_mg: int
    daily_potassium_mg: Optional[int]
    daily_phosphorus_mg: Optional[int]
    daily_water_ml: Optional[int]
    daily_calories_kcal: Optional[int]
    bp_systolic_max: int
    bp_diastolic_max: int
    weight_alert_kg: float
    food_restrictions: Optional[list[str]]

    class Config:
        from_attributes = True


class PatientUpdate(BaseModel):
    daily_sodium_mg: Optional[int] = None
    daily_potassium_mg: Optional[int] = None
    daily_phosphorus_mg: Optional[int] = None
    daily_water_ml: Optional[int] = None
    daily_calories_kcal: Optional[int] = None
    bp_systolic_max: Optional[int] = None
    bp_diastolic_max: Optional[int] = None
    weight_alert_kg: Optional[float] = None
    food_restrictions: Optional[list[str]] = None


class MemberOut(BaseModel):
    user_id: uuid.UUID
    display_name: str
    relation: Optional[str]
    is_secondary_contact: bool

    class Config:
        from_attributes = True


class AddMemberRequest(BaseModel):
    user_id: uuid.UUID
    relation: Optional[str] = None
    is_secondary_contact: bool = False
