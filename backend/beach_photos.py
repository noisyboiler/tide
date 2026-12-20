import base64
import json
import logging
import os
import re
from html import unescape

import httpx
from emergentintegrations.llm.chat import ImageContent, LlmChat, UserMessage

logger = logging.getLogger(__name__)

API = "https://commons.wikimedia.org/w/api.php"
HEADERS = {"User-Agent": "tide.cool/1.0 (https://tide.cool; noisyboiler@googlemail.com)"}
OK_LICENSE = re.compile(r"^(CC0|CC BY(-SA)? [0-9.]+|Public domain|PD.*)$", re.I)
SKIP = re.compile(r"\b(map|plan|logo|diagram|chart|sign|plaque|interior|museum|church|grave|coat of arms|flag|poster|bus|tram|train|car|hotel|street|shop|cafe|"
                  r"restaurant|monument|statue|palace|fans|crowd|helicopter|building|apartment|station|road|parking|unnamed|aircraft|airport|plane|tower|house|"
                  r"farm|bridge|school|toilet|protest|protester|banner|caf[eé]|skate park|night|selfie|portrait|people|man|woman|girl|boy|family|wedding|couple|dog|child|kids?|"
                  r"model|fashion|food|drink|menu|close-?up|macro|insect|bird|flower|plant|shell|stone|fossil|crab)s?\b|\bG-[A-Z]{4}\b|\bATR\s?\d", re.I)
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


async def commons_photos_near(client: httpx.AsyncClient, lat: float, lon: float, name: str = "", radius: int = 3000, limit: int = 14) -> list[dict]:
    r = await client.get(API, params={"action": "query", "format": "json", "generator": "geosearch", "ggscoord": f"{lat}|{lon}",
                                      "ggsradius": radius, "ggslimit": 80, "ggsnamespace": 6, "prop": "imageinfo|coordinates",
                                      "iiprop": "url|extmetadata|mime|size", "iiurlwidth": 1920, "colimit": "max"}, headers=HEADERS)
    r.raise_for_status()
    out = []
    for p in (r.json().get("query") or {}).get("pages", {}).values():
        info = (p.get("imageinfo") or [{}])[0]
        meta = info.get("extmetadata") or {}
        lic = clean(meta.get("LicenseShortName", {}).get("value", ""))
        title = p["title"].removeprefix("File:").rsplit(".", 1)[0].replace("_", " ")
        coords = (p.get("coordinates") or [{}])[0]
        w, h = info.get("width", 0), info.get("height", 0) or 1
        if info.get("mime") != "image/jpeg" or w < 1400 or not 1.2 <= w / h <= 2.6:
            continue
        if not OK_LICENSE.match(lic) or SKIP.search(title) or any(b in title.lower() for b in BLOCKED) or not relevant(title, name) or "lat" not in coords:
            continue
        artist = clean(meta.get("Artist", {}).get("value", ""))[:80]
        out.append({"url": info.get("thumburl") or info["url"], "title": title, "lat": round(coords["lat"], 4), "lon": round(coords["lon"], 4),
                    "artist": "Wikimedia Commons contributor" if not artist or artist.startswith("This illustration") else artist,
                    "license": lic, "page": info.get("descriptionurl", ""),
                    "description": clean(meta.get("ImageDescription", {}).get("value", ""))[:300], "w": w, "h": h})
    out.sort(key=lambda x: -(2 * bool(COASTAL.search(x["title"])) + min(x["w"] / 4000, 1)))
    return [{k: v for k, v in x.items() if k not in ("w", "h")} for x in out[:limit]]


RANK_PROMPT = ("You pick cover photos for a beach website. For each numbered photo, score 0-10 how good it is as a beautiful, wide "
               "scenic view of a beach, sea or coastline. Give 0-3 to selfies, portraits, people as the main subject, close-ups, "
               "objects, animals, food, buildings, signs, interiors, night or blurry shots. Reply with only a JSON array of integers, one per photo, in order.")


def small(url: str) -> str:
    return re.sub(r"/\d+px-", "/500px-", url)


async def rank_photos(client: httpx.AsyncClient, photos: list[dict], keep: int = 10) -> list[dict]:
    imgs, ok = [], []
    for p in photos:
        try:
            r = await client.get(small(p["url"]), headers=HEADERS)
            r.raise_for_status()
        except httpx.HTTPError:
            continue
        imgs.append(ImageContent(image_base64=base64.b64encode(r.content).decode()))
        ok.append(p)
    if not ok:
        raise httpx.HTTPError("no photo could be downloaded")
    chat = LlmChat(api_key=os.environ["EMERGENT_LLM_KEY"], session_id=f"rank-{abs(hash(ok[0]['url']))}",
                   system_message=RANK_PROMPT).with_model("anthropic", "claude-sonnet-5-5")
    reply = await chat.send_message(UserMessage(text=f"{len(ok)} photos, numbered 1 to {len(ok)} in the order attached.", file_contents=imgs))
    scores = json.loads(re.search(r"\[[\d\s,.]*\]", str(reply)).group(0))
    if len(scores) != len(ok):
        raise ValueError(f"expected {len(ok)} scores, got {len(scores)}")
    ranked = sorted(((s, p) for s, p in zip(scores, ok) if s >= 6), key=lambda t: -t[0])
    return [{**p, "quality": s} for s, p in ranked[:keep]]
