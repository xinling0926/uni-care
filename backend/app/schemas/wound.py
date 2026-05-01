from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime
import uuid


class WoundRecordCreate(BaseModel):
    date: date
    care_type: str  # dressing_change | observation
    wound_location: Optional[str] = None
    notes: Optional[str] = None
    photo_url: Optional[str] = None
    therapy_course_id: Optional[uuid.UUID] = None


class WoundRecordOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    date: date
    care_type: str
    wound_location: Optional[str]
    notes: Optional[str]
    photo_url: Optional[str]
    therapy_course_id: Optional[uuid.UUID]
    recorded_at: datetime

    class Config:
        from_attributes = True
