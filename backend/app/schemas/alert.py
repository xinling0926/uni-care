from pydantic import BaseModel
from typing import Optional, Any
from datetime import datetime
import uuid


class AlertOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    type: str
    severity: str
    message: str
    extra: Optional[dict[str, Any]] = None
    is_read: bool
    triggered_at: datetime

    class Config:
        from_attributes = True


class OfflinePeriodCreate(BaseModel):
    start_time: datetime
    end_time: datetime
    secondary_contact_id: Optional[uuid.UUID] = None


class OfflinePeriodOut(BaseModel):
    id: uuid.UUID
    caregiver_id: uuid.UUID
    patient_id: uuid.UUID
    start_time: datetime
    end_time: datetime
    secondary_contact_id: Optional[uuid.UUID]

    class Config:
        from_attributes = True
