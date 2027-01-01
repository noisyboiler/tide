"""Load sample beaches into a local MongoDB so a fresh copy of Tide has content straight away.

Safe to run more than once: records are matched by _id and replaced; beaches you already have are skipped; nothing is deleted.
Usage (from the backend folder, virtual environment on):  python scripts/seed_sample.py
"""
import asyncio
import os
import sys
from pathlib import Path

from bson import json_util
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")
DATA = ROOT / "sample_data" / "sample_beaches.json"


async def main():
    if not DATA.exists():
        sys.exit(f"missing {DATA}")
    db = AsyncIOMotorClient(os.environ["MONGO_URL"])[os.environ["DB_NAME"]]
    data = json_util.loads(DATA.read_text())
    for name, docs in data.items():
        n = 0
        for doc in docs:
            if name == "beaches" and await db.beaches.find_one({"slug": doc["slug"], "_id": {"$ne": doc["_id"]}}):
                continue
            await db[name].replace_one({"_id": doc["_id"]}, doc, upsert=True)
            n += 1
        print(f"{name}: {n} loaded")
    print("done · open http://localhost:3000/beach/knoll-beach-studland")


if __name__ == "__main__":
    asyncio.run(main())
