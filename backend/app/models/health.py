import uuid
from typing import Optional
from sqlalchemy import Integer, Date, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID, ARRAY
from sqlalchemy import Numeric, DateTime
import datetime as dt
from app.db.database import Base


class HealthRecord(Base):
    __tablename__ = "health_records"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    recorded_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    systolic_bp: Mapped[Optional[int]] = mapped_column(Integer)
    diastolic_bp: Mapped[Optional[int]] = mapped_column(Integer)
    weight_kg: Mapped[Optional[float]] = mapped_column(Numeric(4, 1))
    mood_score: Mapped[Optional[int]] = mapped_column(Integer)  # 1-5
    symptoms: Mapped[Optional[list]] = mapped_column(ARRAY(Text))
    notes: Mapped[Optional[str]] = mapped_column(Text)
    recorded_at: Mapped[Optional[dt.datetime]] = mapped_column(DateTime(timezone=True), default=lambda: dt.datetime.utcnow())
    created_at: Mapped[dt.datetime] = mapped_column(default=lambda: dt.datetime.utcnow())
