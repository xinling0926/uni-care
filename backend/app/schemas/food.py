from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import uuid


class FoodItemIn(BaseModel):
    food_name: str
    quantity_desc: Optional[str] = None
    quantity_g: Optional[float] = None
    calories_kcal: Optional[float] = None
    sodium_mg: Optional[float] = None
    potassium_mg: Optional[float] = None
    phosphorus_mg: Optional[float] = None
    water_ml: Optional[float] = None
    is_flagged: bool = False


class NutrientsIn(BaseModel):
    calories_kcal: Optional[float] = None
    sodium_mg: Optional[float] = None
    potassium_mg: Optional[float] = None
    phosphorus_mg: Optional[float] = None
    water_ml: Optional[float] = None
    protein_g: Optional[float] = None
    fat_g: Optional[float] = None
    carbs_g: Optional[float] = None


class ParseRequest(BaseModel):
    raw_input: str
    meal_type: Optional[str] = None


class ParseResponse(BaseModel):
    items: list[FoodItemIn]
    totals: NutrientsIn
    confidence: str
    warnings: list[str]


class FoodRecordCreate(BaseModel):
    meal_type: Optional[str] = None
    source: str  # text | ocr | manual
    items: list[FoodItemIn]
    nutrients: NutrientsIn
    raw_input: Optional[str] = None
    recorded_at: Optional[datetime] = None


class FoodRecordUpdate(BaseModel):
    meal_type: Optional[str] = None
    calories_kcal: Optional[float] = None
    sodium_mg: Optional[float] = None
    potassium_mg: Optional[float] = None
    phosphorus_mg: Optional[float] = None
    water_ml: Optional[float] = None
    protein_g: Optional[float] = None
    fat_g: Optional[float] = None
    carbs_g: Optional[float] = None


class FoodRecordOut(BaseModel):
    id: uuid.UUID
    patient_id: uuid.UUID
    meal_type: Optional[str]
    recorded_at: datetime
    source: str
    is_confirmed: bool
    raw_input: Optional[str]
    calories_kcal: Optional[float]
    sodium_mg: Optional[float]
    potassium_mg: Optional[float]
    phosphorus_mg: Optional[float]
    water_ml: Optional[float]
    protein_g: Optional[float]
    fat_g: Optional[float]
    carbs_g: Optional[float]
    llm_confidence: Optional[str]

    class Config:
        from_attributes = True


class BudgetOut(BaseModel):
    date: str
    sodium_remaining: Optional[float]
    potassium_remaining: Optional[float]
    phosphorus_remaining: Optional[float]
    water_remaining: Optional[float]
    calories_remaining: Optional[float]
    sodium_consumed: float
    potassium_consumed: float
    phosphorus_consumed: float
    water_consumed: float
    calories_consumed: float
    protein_consumed: float
    fat_consumed: float
    carbs_consumed: float
    percentages: dict
