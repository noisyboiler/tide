import asyncio
import json
import os
import re
import sys
from html import unescape
from pathlib import Path

import httpx
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
API = "https://commons.wikimedia.org/w/api.php"
HEADERS = {"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}
PER_BEACH = 8
RADIUS = 2500
OK_LICENSE = re.compile(r"^(CC0|CC BY(-SA)? [0-9.]+|Public domain|PD.*)$", re.I)
SKIP = re.compile(r"\b(map|plan|logo|diagram|chart|sign|plaque|interior|museum|church|grave|coat of arms|flag|poster|bus|train|car)\b", re.I)


def clean(html: str) -> str:
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", html or ""))).strip()


async def photos_near(client: httpx.AsyncClient, lat: float, lon: float) -> list[dict]:
    r = await client.get(API, params={"action": "query", "format": "json", "generator": "geosearch", "ggscoord": f"{lat}|{lon}",
                                      "ggsradius": RADIUS, "ggslimit": 40, "ggsnamespace": 6, "prop": "imageinfo|coordinates",
                                      "iiprop": "url|extmetadata|mime|size", "iiurlwidth": 1920, "colimit": "max"})
    r.raise_for_status()
    out = []
    for p in (r.json().get("query") or {}).get("pages", {}).values():
        info = (p.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata") or {}
        lic = clean(meta.get("LicenseShortName", {}).get("value", ""))
        title = p["title"].removeprefix("File:").rsplit(".", 1)[0].replace("_", " ")
        coords = (p.get("coordinates") or [{}])[0]
        if info.get("mime") != "image/jpeg" or info.get("width", 0) < 1400 or info.get("width", 0) < info.get("height", 0):
            continue
        if not OK_LICENSE.match(lic) or SKIP.search(title) or "lat" not in coords:
            continue
        out.append({"url": info.get("thumburl") or info["url"], "title": title, "lat": round(coords["lat"], 4), "lon": round(coords["lon"], 4),
                    "region": "elsewhere", "artist": clean(meta.get("Artist", {}).get("value", ""))[:80] or "Unknown",
                    "license": lic, "page": info.get("descriptionurl", ""),
                    "description": clean(meta.get("ImageDescription", {}).get("value", ""))[:300]})
    return out


async def main() -> None:
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    beaches = await db.beaches.find({}, {"_id": 0, "name": 1, "lat": 1, "lon": 1}).to_list(500)
    path = ROOT / "coastal_images.json"
    catalog = json.loads(path.read_text())
    seen = {c["page"] for c in catalog} | {c["url"] for c in catalog}
    added = 0
    async with httpx.AsyncClient(timeout=20, headers=HEADERS) as client:
        for b in beaches:
            try:
                found = await photos_near(client, b["lat"], b["lon"])
            except httpx.HTTPError as exc:
                print("skip", b["name"], exc)
                continue
            fresh = [f for f in found if f["page"] not in seen and f["url"] not in seen][:PER_BEACH]
            for f in fresh:
                seen.update({f["page"], f["url"]})
            catalog.extend(fresh)
            added += len(fresh)
            print(f"{b['name']}: +{len(fresh)}")
            await asyncio.sleep(0.5)
    if "--dry" not in sys.argv:
        path.write_text(json.dumps(catalog, indent=1, ensure_ascii=False))
    print("added", added, "total", len(catalog))


asyncio.run(main())
