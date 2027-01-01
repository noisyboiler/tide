"""Export a handful of real beaches into sample_data/sample_beaches.json for local seeding."""
import asyncio
import json
import os
from pathlib import Path

from bson import json_util
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
OUT = ROOT / "sample_data" / "sample_beaches.json"

SLUGS = [
    "knoll-beach-studland", "beach-near-brighton", "wreck-beach-metro-vancouver", "black-s-beach-comte-de-san-diego",
    "maspalomas-dunes-san-bartolome-de-tirajana", "beach-near-le-cap-d-agde-2", "bondi-beach-sydney", "fistral-beach-newquay",
    "porthmeor-beach-st-ives", "weymouth-beach", "charmouth-beach", "rozel-bay-st-martin", "praia-do-barril",
    "kontxa-hondartza-san-sebastian", "strandbad-wannsee-steglitz-zehlendorf",
]
RELATED = ["beach_photos", "beach_access", "beach_events", "beach_food", "beach_guards", "beach_markets", "beach_nature",
           "beach_season", "beach_towns", "beach_visit", "beach_walks", "secret_stories"]


async def main():
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    data = {"beaches": await db.beaches.find({"slug": {"$in": SLUGS}}).to_list(None)}
    for name in RELATED:
        data[name] = await db[name].find({"slug": {"$in": SLUGS}}).to_list(None)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json_util.dumps(data, indent=1))
    print(f"wrote {OUT}: " + ", ".join(f"{k} {len(v)}" for k, v in data.items()))


if __name__ == "__main__":
    asyncio.run(main())
