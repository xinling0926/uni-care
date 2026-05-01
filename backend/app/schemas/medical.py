from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime
import uuid


class MedicalOrderCreate(BaseModel):
    title: str
    content: str
    valid_from: date
    valid_to: Optional[date] = None


class MedicalOrderOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    title: str
    content: str
    valid_from: date
    valid_to: Optional[date]
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


class MedicationPhotoOut(BaseModel):
    id: uuid.UUID
    photo_url: str
    created_at: datetime

    class Config:
        from_attributes = True


class MedicationCreate(BaseModel):
    name: str
    dosage_desc: Optional[str] = None
    schedule_times: list[str] = []
    notes: Optional[str] = None
    stock_count: int = 0
    doses_per_day: int = 1
    alert_days_before: int = 5
    photo_url: Optional[str] = None
    therapy_course_id: Optional[uuid.UUID] = None


class MedicationOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    name: str
    dosage_desc: Optional[str]
    schedule_times: list[str]
    notes: Optional[str]
    stock_count: int
    doses_per_day: int
    alert_days_before: int
    photo_url: Optional[str]
    therapy_course_id: Optional[uuid.UUID]
    is_active: bool
    photos: list[MedicationPhotoOut] = []

    class Config:
        from_attributes = True


class MedicationPhotoCreate(BaseModel):
    photo_url: str


class MedicationLogOut(BaseModel):
    id: uuid.UUID
    medication_id: uuid.UUID
    scheduled_at: datetime
    confirmed_at: Optional[datetime]
    status: str

    class Config:
        from_attributes = True


class StockUpdate(BaseModel):
    stock_count: int
