"""Transactional email through the Resend HTTP API. Disabled (returns False) until EMAIL_API_KEY is configured."""
import logging

import httpx

from .config import get_settings

log = logging.getLogger("nammafix.mail")


def enabled() -> bool:
    return bool(get_settings().email_api_key)


async def send(to: str, subject: str, html: str, text: str) -> bool:
    s = get_settings()
    if not s.email_api_key:
        return False
    try:
        async with httpx.AsyncClient(timeout=10) as c:
            r = await c.post("https://api.resend.com/emails", headers={"Authorization": f"Bearer {s.email_api_key}"},
                             json={"from": s.email_from, "to": [to], "subject": subject, "html": html, "text": text})
        if r.status_code >= 300:
            log.error("email provider rejected message: %s", r.status_code)
            return False
        return True
    except httpx.HTTPError:
        log.exception("email send failed")
        return False
