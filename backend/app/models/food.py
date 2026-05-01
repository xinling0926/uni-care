import uuid
from typing import Optional
from sqlalchemy import String, Boolean, ForeignKey, Text, Numeric
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.dialects.postgresql import UUID
from datetime import datetime, timezone
from app.db.database import Base


class FoodRecord(Base):
    __tablename__ = "food_records"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    recorded_by: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), nullable=False)
    meal_type: Mapped[Optional[str]] = mapped_column(String(20))  # breakfast|lunch|dinner|snack
    recorded_at: Mapped[datetime] = mapped_column(default=lambda: datetime.utcnow())
    source: Mapped[str] = mapped_column(String(20), nullable=False)  # text|ocr|manual
    raw_input: Mapped[Optional[str]] = mapped_column(Text)
    is_confirmed: Mapped[bool] = mapped_column(Boolean, default=False)

    calories_kcal: Mapped[Optional[float]] = mapped_column(Numeric(7, 1))
    sodium_mg: Mapped[Optional[float]] = mapped_column(Numeric(7, 1))
    potassium_mg: Mapped[Optional[float]] = mapped_column(Numeric(7, 1))
    phosphorus_mg: Mapped[Optional[float]] = mapped_column(Numeric(7, 1))
    water_ml: Mapped[Optional[float]] = mapped_column(Numeric(7, 1))
    protein_g: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    fat_g: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    carbs_g: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    llm_confidence: Mapped[Optional[str]] = mapped_column(String(10))  # high|medium|low

    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.utcnow())
    updated_at: Mapped[datetime] = mapped_column(default=lambda: datetime.utcnow(), onupdate=lambda: datetime.utcnow())

    items: Mapped[list["FoodRecordItem"]] = relationship(back_populates="record", cascade="all, delete-orphan")


class FoodRecordItem(Base):
    __tablename__ = "food_record_items"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    food_record_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("food_records.id", ondelete="CASCADE"), nullable=False)
    food_name: Mapped[str] = mapped_column(String(200), nullable=False)
    quantity_desc: Mapped[Optional[str]] = mapped_column(String(100))
    quantity_g: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    calories_kcal: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    sodium_mg: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    potassium_mg: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    phosphorus_mg: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    water_ml: Mapped[Optional[float]] = mapped_column(Numeric(6, 1))
    is_flagged: Mapped[bool] = mapped_column(Boolean, default=False)

    record: Mapped["FoodRecord"] = relationship(back_populates="items")
