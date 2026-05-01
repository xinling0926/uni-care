from pydantic import BaseModel, field_validator
from typing import Optional
from datetime import date, datetime
import uuid


class HealthRecordCreate(BaseModel):
    date: date
    systolic_bp: Optional[int] = None
    diastolic_bp: Optional[int] = None
    weight_kg: Optional[float] = None
    mood_score: Optional[int] = None
    symptoms: Optional[list[str]] = None
    notes: Optional[str] = None
    recorded_at: Optional[datetime] = None

    @field_validator("mood_score")
    @classmethod
    def validate_mood(cls, v):
        if v is not None and not (1 <= v <= 5):
            raise ValueError("mood_score must be between 1 and 5")
        return v


class HealthRecordOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    date: date
    systolic_bp: Optional[int]
    diastolic_bp: Optional[int]
    weight_kg: Optional[float]
    mood_score: Optional[int]
    symptoms: Optional[list[str]]
    notes: Optional[str]
    recorded_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True
