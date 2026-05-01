from fastapi import APIRouter
from app.api.v1.routes import auth, patients, food, medical, health, echo, alerts, push, insights, family, wound, therapy

router = APIRouter(prefix="/api/v1")
router.include_router(auth.router)
router.include_router(patients.router)
router.include_router(food.router)
router.include_router(medical.router)
router.include_router(health.router)
router.include_router(echo.router)
router.include_router(alerts.router)
router.include_router(push.router)
router.include_router(insights.router)
router.include_router(family.router)
router.include_router(wound.router)
router.include_router(therapy.router)
