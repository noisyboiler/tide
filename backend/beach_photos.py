import re
from html import unescape

import httpx

API = "https://commons.wikimedia.org/w/api.php"
HEADERS = {"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}
OK_LICENSE = re.compile(r"^(CC0|CC BY(-SA)? [0-9.]+|Public domain|PD.*)$", re.I)
SKIP = re.compile(r"\b(map|plan|logo|diagram|chart|sign|plaque|interior|museum|church|grave|coat of arms|flag|poster|bus|tram|train|car|hotel|street|shop|cafe|"
                  r"restaurant|monument|statue|palace|fans|crowd|helicopter|building|apartment|station|road|parking|unnamed|aircraft|airport|plane|tower|house|"
                  r"farm|bridge|school|toilet|protest|protester|banner|caf[eé]|skate park|night)s?\b|\bG-[A-Z]{4}\b|\bATR\s?\d", re.I)
COASTAL = re.compile(r"\b(beach|bay|sands?|sea|seaside|coast|coastal|cove|shore|surf|surfing|waves?|tide|cliffs?|rocks?|harbou?r|lighthouse|sunset|sunrise|"
                     r"praia|playa|plage|strand|tr[aà]igh|anse|ocean|dunes?|lagoon|bucht|spiaggia|hondartza|paralia|headland|point|porth)\b", re.I)


BLOCKED = ("headland hotel", "pink hotel", "wilshire montana", "pch santa monica", "tunnel vision", "kontxako abordaia", "navagio carron", "fifa",
           "pinheiro", "helvetia", "napoleon", "crosses", "tanning", "national trust", "the corso", "estágio", "pm 42", "coconut plantation",
           "следы", "гора со", "лагос", "manly nsw", "elation 290", "surfing centre", "general gallery")


def clean(html: str) -> str:
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]+>", "", html or ""))).strip()


def relevant(title: str, name: str) -> bool:
    words = [w for w in re.findall(r"\w+", name.lower()) if len(w) > 3 and w not in ("beach", "bay", "sands", "praia", "playa", "plage")]
    return bool(COASTAL.search(title)) or any(w in title.lower() for w in words)


async def commons_photos_near(client: httpx.AsyncClient, lat: float, lon: float, name: str = "", radius: int = 2500, limit: int = 8) -> list[dict]:
    r = await client.get(API, params={"action": "query", "format": "json", "generator": "geosearch", "ggscoord": f"{lat}|{lon}",
                                      "ggsradius": radius, "ggslimit": 40, "ggsnamespace": 6, "prop": "imageinfo|coordinates",
                                      "iiprop": "url|extmetadata|mime|size", "iiurlwidth": 1920, "colimit": "max"}, headers=HEADERS)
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
        if not OK_LICENSE.match(lic) or SKIP.search(title) or any(b in title.lower() for b in BLOCKED) or not relevant(title, name) or "lat" not in coords:
            continue
        artist = clean(meta.get("Artist", {}).get("value", ""))[:80]
        out.append({"url": info.get("thumburl") or info["url"], "title": title, "lat": round(coords["lat"], 4), "lon": round(coords["lon"], 4),
                    "artist": "Wikimedia Commons contributor" if not artist or artist.startswith("This illustration") else artist,
                    "license": lic, "page": info.get("descriptionurl", ""),
                    "description": clean(meta.get("ImageDescription", {}).get("value", ""))[:300]})
    return out[:limit]
