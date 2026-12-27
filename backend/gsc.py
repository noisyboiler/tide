import os
import re
import time
from datetime import datetime
from urllib.parse import quote

import httpx

CONNECTORS_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
API = "https://searchconsole.googleapis.com/webmasters/v3/sites/"
_tokens: dict[str, tuple[str, float]] = {}


class ConnectorError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


def _expiry(expires_at) -> float:
    try:
        return datetime.fromisoformat(expires_at.replace("Z", "+00:00")).timestamp()
    except (AttributeError, ValueError):
        return time.time() + 300


async def provider_token(connection_id: str, fresh: bool = False) -> str:
    token, expires = _tokens.get(connection_id, ("", 0.0))
    if token and not fresh and time.time() < expires - 60:
        return token
    async with httpx.AsyncClient(timeout=15) as client:
        r = await client.post(CONNECTORS_BASE.rstrip("/") + "/connectors/v2/access-token",
                              headers={"Authorization": f"Bearer {os.environ['EMERGENT_LLM_KEY']}"}, json={"connection_id": connection_id})
    body = r.json()
    if r.status_code != 200:
        raise ConnectorError(body.get("code", "provider_error"), body.get("message", r.text))
    _tokens[connection_id] = (body["access_token"], _expiry(body.get("expires_at")))
    return body["access_token"]


async def call(method: str, path: str, **kwargs) -> httpx.Response:
    cid = os.environ["GSC_CONNECTION_ID"]
    url = API + quote(os.environ["GSC_SITE_URL"], safe="") + path
    for fresh in (False, True):
        token = await provider_token(cid, fresh=fresh)
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.request(method, url, headers={"Authorization": f"Bearer {token}"}, **kwargs)
        if r.status_code != 401:
            return r
    return r


async def analytics(start: str, end: str, dims: list, rows: int = 1000) -> list:
    r = await call("POST", "/searchAnalytics/query", json={"startDate": start, "endDate": end, "dimensions": dims, "rowLimit": rows, "dataState": "all"})
    r.raise_for_status()
    return r.json().get("rows", [])


BEACH_URL = re.compile(r"^https?://(?:www\.)?tide\.cool/(?:api/html/)?beach/([^/?#]+)")


def beach_slug(url: str):
    m = BEACH_URL.match(url)
    return m.group(1) if m else None
