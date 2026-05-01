from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime
import uuid


class TherapyCourseCreate(BaseModel):
    name: str
    notes: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class TherapyCourseUpdate(BaseModel):
    name: Optional[str] = None
    notes: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None


class TherapyCourseOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    name: str
    notes: Optional[str]
    start_date: Optional[date]
    end_date: Optional[date]
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True
