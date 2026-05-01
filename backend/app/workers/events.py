import asyncio
from collections import defaultdict
from typing import Callable, Awaitable

_handlers: dict[str, list[Callable]] = defaultdict(list)


def on(event: str):
    def decorator(fn: Callable[..., Awaitable]):
        _handlers[event].append(fn)
        return fn
    return decorator


async def emit(event: str, payload: dict):
    for handler in _handlers.get(event, []):
        asyncio.create_task(handler(payload))
