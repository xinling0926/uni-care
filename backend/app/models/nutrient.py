import uuid
from sqlalchemy import Date, ForeignKey, Numeric, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID
import datetime as dt
from datetime import timezone
from app.db.database import Base


class NutrientDailyTotal(Base):
    __tablename__ = "nutrient_daily_totals"
    __table_args__ = (UniqueConstraint("patient_id", "date"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    patient_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("patients.id", ondelete="CASCADE"), nullable=False)
    date: Mapped[dt.date] = mapped_column(Date, nullable=False)
    calories_kcal: Mapped[float] = mapped_column(Numeric(7, 1), default=0)
    sodium_mg: Mapped[float] = mapped_column(Numeric(7, 1), default=0)
    potassium_mg: Mapped[float] = mapped_column(Numeric(7, 1), default=0)
    phosphorus_mg: Mapped[float] = mapped_column(Numeric(7, 1), default=0)
    water_ml: Mapped[float] = mapped_column(Numeric(7, 1), default=0)
    protein_g: Mapped[float] = mapped_column(Numeric(6, 1), default=0)
    fat_g: Mapped[float] = mapped_column(Numeric(6, 1), default=0)
    carbs_g: Mapped[float] = mapped_column(Numeric(6, 1), default=0)
    updated_at: Mapped[dt.datetime] = mapped_column(default=lambda: dt.datetime.utcnow(), onupdate=lambda: dt.datetime.utcnow())
