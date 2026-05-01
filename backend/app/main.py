from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from app.api.v1.router import router
from app.workers.scheduler import setup_scheduler
import app.workers.food_worker  # register handlers
import app.workers.health_worker
import os

UPLOAD_DIR = "/tmp/uni-care-uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

app = FastAPI(title="Uni-Care API", version="1.0.0")
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://192.168.50.107:3000", "https://uni-care.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.on_event("startup")
async def startup():
    from app.core.config import get_settings
    import logging
    s = get_settings()
    logging.getLogger("uvicorn.error").info(f"[STARTUP] GEMINI key=...{s.gemini_api_key[-5:]}")
    setup_scheduler()


@app.get("/health")
async def healthcheck():
    return {"status": "ok"}
