from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.database import get_db
from app.core.deps import get_current_user
from app.models.user import User
from pydantic import BaseModel

router = APIRouter(prefix="/push", tags=["push"])


class SubscribeRequest(BaseModel):
    subscription: dict


@router.post("/subscribe", status_code=201)
async def subscribe(body: SubscribeRequest, db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    user.push_subscription = body.subscription
    await db.commit()
    return {"ok": True}


@router.delete("/subscribe", status_code=204)
async def unsubscribe(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    user.push_subscription = None
    await db.commit()
