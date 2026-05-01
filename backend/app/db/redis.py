from typing import Optional
import redis.asyncio as aioredis
from app.core.config import get_settings

settings = get_settings()
_redis: Optional[aioredis.Redis] = None


async def get_redis() -> aioredis.Redis:
    global _redis
    if _redis is None:
        _redis = aioredis.from_url(settings.redis_url, decode_responses=True)
    return _redis


def budget_key(patient_id: str, date: str) -> str:
    return f"budget:{patient_id}:{date}"
