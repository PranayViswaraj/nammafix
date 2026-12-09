import asyncio
import logging

from .config import get_settings
from .db import owner

log = logging.getLogger("nammafix.scheduler")
last_run: dict[str, object] = {"expire_offers": None, "expired": 0}


async def expire_offers_loop() -> None:
    """Expire stale technician offers (and re-offer when auto-matching is on) every minute."""
    while True:
        try:
            async with owner() as c:
                cur = await c.execute("select public.expire_offers() as n")
                n = (await cur.fetchone())["n"]
            last_run.update(expire_offers="ok", expired=n)
            if n:
                log.info("expired %s offers", n)
        except asyncio.CancelledError:
            raise
        except Exception as e:  # keep the loop alive
            last_run["expire_offers"] = f"error: {e}"
            log.exception("expire_offers failed")
        await asyncio.sleep(max(30, get_settings().scheduler_interval_sec))


def start() -> asyncio.Task | None:
    return asyncio.create_task(expire_offers_loop()) if get_settings().scheduler_enabled else None
