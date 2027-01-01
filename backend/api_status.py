import asyncio
import os
import re
import time
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

import httpx

UA = {"User-Agent": "tide.cool/1.0 (https://tide.cool) status check"}
LIMIT_HEADER = re.compile(r"rate-?limit|retry-after|quota|x-ratelimit", re.I)
STATUS_CACHE: dict = {"at": 0.0, "data": None}
ARCQ = {"where": "1=1", "returnCountOnly": "true", "f": "json"}


def probes(cfg: dict) -> list[dict]:
    yt, windy = os.environ.get("YOUTUBE_API_KEY"), os.environ.get("WINDY_API_KEY")
    out = [
        dict(name="Open-Meteo forecast", group="weather", used="weather, sunshine, rain alerts, sunny-week",
             url="https://api.open-meteo.com/v1/forecast", params={"latitude": 50.64, "longitude": -1.95, "current": "temperature_2m"}, policy="10,000 calls/day free"),
        dict(name="Open-Meteo marine", group="weather", used="waves, swell, sea temperature, surf ratings",
             url="https://marine-api.open-meteo.com/v1/marine", params={"latitude": 50.64, "longitude": -1.9, "current": "wave_height"}, policy="10,000 calls/day free"),
        dict(name="Open-Meteo geocoding", group="places", used="town search",
             url="https://geocoding-api.open-meteo.com/v1/search", params={"name": "Studland", "count": 1}),
        dict(name="NOAA space weather", group="weather", used="aurora chance",
             url="https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json"),
        dict(name="Photon (Komoot)", group="places", used="beach and town search",
             url="https://photon.komoot.io/api/", params={"q": "Studland", "limit": 1}),
        dict(name="Nominatim (OpenStreetMap)", group="places", used="place lookups",
             url="https://nominatim.openstreetmap.org/search", params={"q": "Studland", "format": "json", "limit": 1}, policy="max 1 request/second"),
        dict(name="BigDataCloud", group="places", used="visitor's nearest town",
             url="https://api.bigdatacloud.net/data/reverse-geocode-client", params={"latitude": 50.64, "longitude": -1.95, "localityLanguage": "en"}),
        dict(name="OSRM routing", group="places", used="drive times",
             url="https://routing.openstreetmap.de/routed-car/route/v1/driving/-1.95,50.64;-1.98,50.71", params={"overview": "false"}),
        dict(name="Wikimedia Commons", group="photos", used="beach, bonus and skinny-dipping photos",
             url="https://commons.wikimedia.org/w/api.php", params={"action": "query", "meta": "siteinfo", "format": "json", "maxlag": 5}),
        dict(name="Wikipedia", group="content", used="beach summaries and facts",
             url="https://en.wikipedia.org/api/rest_v1/page/summary/Studland"),
        dict(name="Wikidata", group="content", used="beach facts, naturist and LGBT+ tags",
             url="https://query.wikidata.org/sparql", params={"query": "ASK {}", "format": "json"}, policy="60s query time per minute"),
        dict(name="Openverse", group="photos", used="naturist photos per beach",
             url="https://api.openverse.org/v1/images/", params={"q": "beach", "page_size": 1},
             paused_until=cfg.get("openverse_until", 0)),
        dict(name="iNaturalist", group="content", used="wildlife seen at beaches",
             url="https://api.inaturalist.org/v1/observations", params={"per_page": 1}, policy="~60 requests/minute"),
        dict(name="Google News RSS", group="content", used="beach news",
             url="https://news.google.com/rss/search", params={"q": "beach", "hl": "en-GB"}),
        dict(name="EEA bathing water", group="water", used="water quality across Europe",
             url=cfg["eea"], params=ARCQ),
        dict(name="SEPA bathing water", group="water", used="Scottish water quality", url=cfg["sepa_now"]),
        dict(name="Beaches.ie", group="water", used="Irish water quality", url=cfg["ireland"], params={"$top": 1}),
        dict(name="DAERA bathing water", group="water", used="Northern Ireland water quality", url=cfg["daera"], params=ARCQ),
        dict(name="Scottish Water overflows", group="sewage", used="Scottish sewage spills", url=cfg["scottish"]),
        dict(name="Dŵr Cymru overflows", group="sewage", used="Welsh sewage spills", url=cfg["dcww"], params=ARCQ),
    ]
    out += [dict(name=f"{k} overflows", group="sewage", used="sewage spill alerts and leagues", url=u, params=ARCQ) for k, u in cfg["edm"].items()]
    out += [dict(name=f"Overpass ({u.split('/')[2]})", group="map data", used="naturist beaches, food, toilets, watersports",
                 url=u, method="POST", data={"data": "[out:json][timeout:5];node(1);out ids;"}, overpass=True) for u in cfg["overpass"]]
    out.append(dict(name="YouTube Data API", group="video", used="surf and bonus videos, weekly big-wave feed",
                    url="https://www.googleapis.com/youtube/v3/videos", params={"part": "id", "id": "tJoEJ2TmiwU", "key": yt},
                    policy="10,000 units/day", missing=not yt))
    out.append(dict(name="Windy webcams", group="video", used="beach webcams", url=cfg["windy"], params={"limit": 1},
                    headers={"x-windy-api-key": windy or ""}, missing=not windy))
    return out


def limits_from(r: httpx.Response) -> dict:
    return {k.lower(): v for k, v in r.headers.items() if LIMIT_HEADER.search(k)}


async def overpass_slots(client: httpx.AsyncClient, url: str) -> dict:
    try:
        t = (await client.get(url.replace("/interpreter", "/status"), timeout=6)).text
    except Exception:
        return {}
    out = {}
    if m := re.search(r"Rate limit: (\d+)", t):
        out["rate limit"] = f"{m.group(1)} slots"
    if m := re.search(r"(\d+) slots? available now", t):
        out["free now"] = m.group(1)
    return out


def verdict(code: int, body: str, keyed: bool) -> tuple[str, str]:
    if 200 <= code < 300:
        return "ok", ""
    if code in (429, 509, 629):
        return "limited", "too many requests right now"
    if code in (401, 403):
        m = re.search(r'"message":\s*"([^"]{0,140})', body)
        return "blocked", (m.group(1) if m else "access refused") + (" (check the key)" if keyed else " · they may be blocking our server or have moved this service")
    if code >= 500:
        return "down", "their server is having trouble"
    return "error", f"unexpected reply {code}"


async def run_probe(client: httpx.AsyncClient, p: dict) -> dict:
    row = {k: p.get(k) for k in ("name", "group", "used", "policy")}
    if p.get("missing"):
        return {**row, "status": "not set up", "note": "no API key saved"}
    t0 = time.perf_counter()
    try:
        r = await client.request(p.get("method", "GET"), p["url"], params=p.get("params"), data=p.get("data"),
                                 headers={**UA, **(p.get("headers") or {})}, timeout=12)
        status, note = verdict(r.status_code, r.text[:2000], "key" in (p.get("params") or {}) or bool(p.get("headers")))
        lim = limits_from(r)
        if p.get("overpass"):
            lim.update(await overpass_slots(client, p["url"]))
            if status == "ok" and lim.get("free now") == "0":
                status, note = "limited", "no free slots right now"
        row.update(status=status, note=note, http=r.status_code, limits=lim)
    except httpx.TimeoutException:
        row.update(status="down", note="no answer within 12 seconds")
    except Exception as e:
        row.update(status="down", note=type(e).__name__)
    row["ms"] = round((time.perf_counter() - t0) * 1000)
    if (p.get("paused_until") or 0) > time.time():
        row["note"] = (row.get("note") or "") + f" · Tide paused calls until {datetime.fromtimestamp(p['paused_until'], timezone.utc):%H:%M} UTC after a refusal"
    return row


async def internal_rows(db) -> list[dict]:
    now = datetime.now(timezone.utc)
    day = now.strftime("%Y-%m-%d")
    yt_day = datetime.now(ZoneInfo("America/Los_Angeles")).date().isoformat()
    ai = (await db.cache.find_one({"_id": f"bonus-quota-{day}"}) or {}).get("n", 0)
    yts = (await db.cache.find_one({"_id": f"yt-quota-{yt_day}"}) or {}).get("n", 0)
    env = os.environ.get
    rows = [
        dict(name="Emergent AI (Claude)", group="AI", used="summaries, photo checks, scenic picks", status="ok" if env("EMERGENT_LLM_KEY") else "not set up",
             limits={"photo checks today": f"{ai} / 300"}, note="Tide's own daily cap" if ai < 300 else "daily photo-check cap reached · resets at midnight UTC"),
        dict(name="YouTube searches (Tide's cap)", group="video", used="weekly big-wave search", status="ok" if yts <= 90 else "limited",
             limits={"searches today": f"{yts} / 90"}, note="each search costs 100 of 10,000 daily units"),
        dict(name="Emergent email", group="email", used="alerts, digests, confirmations, owner link", status="ok" if env("EMERGENT_EMAIL_KEY") else "not set up"),
        dict(name="Emergent object storage", group="photos", used="visitor photo uploads", status="ok" if env("EMERGENT_STORAGE_KEY") else "not set up"),
        dict(name="Stripe", group="payments", used="donations", status="ok" if env("STRIPE_SECRET_KEY") else "not set up",
             note=f"mode: {env('STRIPE_MODE') or 'test'}"),
        dict(name="Google Search Console", group="search", used="weekly search insights", status="ok" if env("GSC_CONNECTION_ID") else "not set up"),
        dict(name="IndexNow (Bing)", group="search", used="tells Bing about new pages", status="ok" if env("INDEXNOW_KEY") else "not set up"),
        dict(name="Instagram", group="social", used="beach photos from Instagram", status="ok" if env("INSTAGRAM_APP_ID") else "not set up"),
        dict(name="Facebook", group="social", used="Facebook sign-in / sharing", status="ok" if env("META_APP_ID") else "not set up"),
    ]
    for r in rows[2:]:
        r["note"] = " · ".join(x for x in ("key saved, not tested live" if r["status"] == "ok" else "", r.get("note", "")) if x)
    return rows


async def api_status(db, cfg: dict, fresh: bool = False) -> dict:
    if not fresh and STATUS_CACHE["data"] and STATUS_CACHE["at"] > time.time() - 60:
        return STATUS_CACHE["data"]
    async with httpx.AsyncClient(follow_redirects=True) as client:
        live = await asyncio.gather(*(run_probe(client, p) for p in probes(cfg)))
    rows = list(live) + await internal_rows(db)
    order = {"down": 0, "blocked": 1, "limited": 2, "error": 3, "not set up": 4, "ok": 5}
    rows.sort(key=lambda r: (order.get(r["status"], 9), r["group"], r["name"]))
    counts: dict = {}
    for r in rows:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    data = {"checked_at": datetime.now(timezone.utc).isoformat(), "counts": counts, "items": rows}
    STATUS_CACHE.update(at=time.time(), data=data)
    return data
