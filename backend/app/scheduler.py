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


_last_inline = 0.0


async def maybe_run() -> None:
    """On hosts with no background loop (serverless), expire stale offers opportunistically: at most once a minute, triggered by traffic."""
    global _last_inline
    import time
    if get_settings().scheduler_enabled or time.monotonic() - _last_inline < 60:
        return
    _last_inline = time.monotonic()
    try:
        async with owner() as c:
            n = (await (await c.execute("select public.expire_offers() as n")).fetchone())["n"]
        last_run.update(expire_offers="ok-inline", expired=n)
    except Exception:
        log.exception("inline expire_offers failed")


def start() -> asyncio.Task | None:
    return asyncio.create_task(expire_offers_loop()) if get_settings().scheduler_enabled else None
