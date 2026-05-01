from __future__ import annotations
import json
from pywebpush import webpush, WebPushException
from app.core.config import get_settings

settings = get_settings()


def send_push(subscription: dict, title: str, body: str, tag: str, url: str = "/", alert_id: str | None = None):
    payload = json.dumps({
        "title": title,
        "body": body,
        "icon": "/icons/icon-192.png",
        "badge": "/icons/badge-72.png",
        "tag": tag,
        "data": {"url": url, "alert_id": alert_id},
    })
    try:
        webpush(
            subscription_info=subscription,
            data=payload,
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": f"mailto:{settings.vapid_claim_email}"},
        )
    except WebPushException as e:
        # Log but don't raise — push failure shouldn't break the request
        print(f"Push failed: {e}")


async def broadcast_push(subscriptions: list[dict], title: str, body: str, tag: str, url: str = "/"):
    for sub in subscriptions:
        send_push(sub, title, body, tag, url)
