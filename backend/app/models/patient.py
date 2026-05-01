import uuid
from typing import Optional
from sqlalchemy import String, Integer, Boolean, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID, ARRAY
from datetime import datetime, timezone
from app.db.database import Base


class Patient(Base):
    __tablename__ = "patients"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    birth_year: Mapped[Optional[int]] = mapped_column(Integer)
    primary_caregiver_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"))

    daily_sodium_mg: Mapped[int] = mapped_column(Integer, default=1500)
    daily_potassium_mg: Mapped[Optional[int]] = mapped_column(Integer)
    daily_phosphorus_mg: Mapped[Optional[int]] = mapped_column(Integer)
    daily_water_ml: Mapped[Optional[int]] = mapped_column(Integer)
    daily_calories_kcal: Mapped[Optional[int]] = mapped_column(Integer)

    bp_systolic_max: Mapped[int] = mapped_column(Integer, default=140)
    bp_diastolic_max: Mapped[int] = mapped_column(Integer, default=90)
    weight_alert_kg: Mapped[float] = mapped_column(default=1.0)

    food_restrictions: Mapped[Optional[list]] = mapped_column(ARRAY(Text))
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.utcnow())
    updated_at: Mapped[datetime] = mapped_column(default=lambda: datetime.utcnow(), onupdate=lambda: datetime.utcnow())

    members: Mapped[list["PatientMember"]] = relationship(back_populates="patient")


class PatientMember(Base):
    __tablename__ = "patient_members"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    relation: Mapped[Optional[str]] = mapped_column(String(50))
    is_secondary_contact: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.utcnow())

    patient: Mapped["Patient"] = relationship(back_populates="members")
