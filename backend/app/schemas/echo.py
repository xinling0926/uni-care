from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime
import uuid


class EncouragementCreate(BaseModel):
    message: str
    scheduled_date: date


class EncouragementOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    sent_by: uuid.UUID
    message: str
    scheduled_date: date
    sent_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


class RehabCheckinCreate(BaseModel):
    notes: Optional[str] = None


class RehabCheckinOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    checked_at: datetime
    notes: Optional[str]

    class Config:
        from_attributes = True
